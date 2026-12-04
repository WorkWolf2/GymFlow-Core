package com.gymflow.app.access.service;


import com.gymflow.app.access.entity.Access;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.access.entity.NfcTag;
import com.gymflow.app.access.entity.DenialReason;
import com.gymflow.app.access.dto.AccessBridgeRequest;
import com.gymflow.app.access.dto.AccessBridgeResponse;
import com.gymflow.app.access.dto.AccessResponse;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.access.repository.AccessRepository;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.gym.GymSettingsService;
import com.gymflow.app.access.repository.NfcTagRepository;
import com.gymflow.app.access.nfc.NfcAccessValidator;
import com.gymflow.app.access.nfc.AccessBridgeWebSocketHandler;
import com.gymflow.app.access.nfc.NfcEventPublisher;
import com.gymflow.app.core.auth.StaffUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AccessService {

    private final AccessRepository accessRepository;
    private final GymRepository gymRepository;
    private final GymSettingsService gymSettingsService;
    private final NfcTagRepository nfcTagRepository;
    private final NfcAccessValidator accessValidator;
    private final AccessBridgeWebSocketHandler accessBridgeWebSocketHandler;
    private final NfcEventPublisher nfcEventPublisher;

    @Value("${access.bridge.api-key:}")
    private String bridgeApiKey;

    @Value("${access.bridge.relay-seconds:3}")
    private int bridgeRelaySeconds;

    @Value("${nfc.default-gym-id:00000000-0000-0000-0000-000000000001}")
    private String defaultGymId;

    @Transactional(readOnly = true)
    public Page<Access> list(Pageable pageable) {
        return accessRepository.findByGymIdOrderByAccessTimeDesc(currentGymId(), pageable);
    }

    @Transactional(readOnly = true)
    public List<Access> listByUser(UUID userId) {
        return accessRepository.findByUserIdAndGymIdOrderByAccessTimeDesc(userId, currentGymId());
    }

    @Transactional(readOnly = true)
    public RealtimeStats getRealtimeStats() {
        UUID gymId = currentGymId();
        LocalDateTime startOfDay = LocalDate.now().atStartOfDay();
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime twoHoursAgo = now.minusHours(2);

        long todayTotal = accessRepository.countByGymIdAndAccessTimeBetween(gymId, startOfDay, now);
        long todayDenied = accessRepository.countByGymIdAndGrantedFalseAndAccessTimeBetween(gymId, startOfDay, now);
        long present = accessRepository.countDistinctUsersPresent(gymId, twoHoursAgo);
        List<AccessResponse> recent = accessRepository.findTop20ByGymIdOrderByAccessTimeDesc(gymId)
            .stream().map(AccessResponse::from).toList();

        return new RealtimeStats(todayTotal, todayDenied, present, recent);
    }

    public record RealtimeStats(
        long accessesToday,
        long deniedToday,
        long usersPresent,
        List<AccessResponse> recentAccesses
    ) {}

    @Transactional
    public AccessResponse validateManual(String accessId) {
        if (accessId == null || accessId.isBlank()) {
            throw new BusinessException("Inserisci ID cliente o tag NFC");
        }

        UUID gymId = currentGymId();
        String identifier = accessId.trim().toUpperCase();
        NfcAccessValidator.ValidationResult result = accessValidator.validate(identifier, gymId);
        Gym gym = gymRepository.findById(gymId)
            .orElseThrow(() -> new BusinessException("Palestra non trovata"));

        Access access = Access.builder()
            .gym(gym)
            .user(result.user())
            .nfcTagUid(identifier)
            .deviceId("manual")
            .deviceIp("web")
            .granted(result.granted())
            .denialReason(result.denialReason())
            .build();

        Access saved = accessRepository.save(access);
        nfcEventPublisher.publishAccessEvent(saved, result.user(), "manual", result.remainingEntries(), result.packageName());

        if (result.granted()) {
            accessBridgeWebSocketHandler.sendOpenDoor(gymId, resolveRelaySeconds(gymId), "manual-validation");
        }

        return AccessResponse.from(saved);
    }

    public boolean openDoor() {
        UUID gymId = currentGymId();
        return accessBridgeWebSocketHandler.sendOpenDoor(gymId, resolveRelaySeconds(gymId), "manual-open-door");
    }

    private int resolveRelaySeconds(UUID gymId) {
        if (gymId == null) {
            return bridgeRelaySeconds;
        }
        Object raw = gymSettingsService.getSettings(gymId).get("nfcRelaySeconds");
        if (raw == null) {
            return bridgeRelaySeconds;
        }
        try {
            int val = raw instanceof Number n ? n.intValue() : Integer.parseInt(raw.toString().trim());
            return (val >= 1 && val <= 30) ? val : bridgeRelaySeconds;
        } catch (NumberFormatException e) {
            return bridgeRelaySeconds;
        }
    }

    public boolean isValidBridgeApiKey(String apiKey) {
        return constantTimeEquals(bridgeApiKey, apiKey);
    }

    public boolean isValidBridgeApiKey(UUID gymId, String apiKey) {
        if (gymId != null) {
            String gymKey = gymRepository.findById(gymId)
                .map(Gym::getSettings)
                .map(s -> s.get("bridgeApiKey"))
                .map(Object::toString)
                .filter(k -> !k.isBlank())
                .orElse(null);
            if (gymKey != null) {
                return constantTimeEquals(gymKey, apiKey);
            }
        }
        return constantTimeEquals(bridgeApiKey, apiKey);
    }

    private boolean constantTimeEquals(String expected, String provided) {
        if (expected == null || expected.isBlank() || provided == null) {
            return false;
        }
        return MessageDigest.isEqual(
            expected.getBytes(StandardCharsets.UTF_8),
            provided.getBytes(StandardCharsets.UTF_8)
        );
    }

    @Transactional
    public AccessBridgeResponse validateBridge(AccessBridgeRequest request) {
        return validateBridge(request, null);
    }

    @Transactional
    public AccessBridgeResponse validateBridge(AccessBridgeRequest request, UUID expectedGymId) {
        String tagUid = normalizeTag(request.tagUid());
        if (tagUid.isBlank()) {
            throw new BusinessException("Tag NFC non valido");
        }

        String deviceId = normalizeDeviceValue(request.deviceId(), "local-bridge");
        String deviceIp = normalizeDeviceValue(request.deviceIp(), "local-pc");
        NfcAccessValidator.ValidationResult result = accessValidator.validate(tagUid, expectedGymId);
        if (expectedGymId != null && result.gymId() != null && !result.gymId().equals(expectedGymId)) {
            throw new BusinessException("Tag NFC non appartenente alla palestra del bridge");
        }
        Gym gym = resolveGym(result, expectedGymId);

        Access access = Access.builder()
            .gym(gym)
            .user(result.user())
            .nfcTagUid(tagUid)
            .deviceId(deviceId)
            .deviceIp(deviceIp)
            .granted(result.granted())
            .denialReason(result.denialReason())
            .build();

        Access saved = accessRepository.save(access);
        publishBridgeEvent(saved, result, tagUid, deviceId, gym);

        String command = result.granted() ? "OPEN" : "DENY";
        String message = result.granted()
            ? "Accesso consentito"
            : denialMessage(result.denialReason());

        return new AccessBridgeResponse(
            saved.getId(),
            result.granted(),
            command,
            result.denialReason(),
            message,
            result.granted() ? resolveRelaySeconds(gym.getId()) : null,
            result.user() != null ? result.user().getId() : null,
            result.user() != null ? result.user().getClientCode() : null,
            result.user() != null ? result.user().getFullName() : null,
            tagUid,
            deviceId,
            saved.getAccessTime()
        );
    }

    private UUID currentGymId() {
        StaffUserDetails d = (StaffUserDetails)
            SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return d.getGymId();
    }

    private String normalizeTag(String value) {
        return value == null ? "" : value.replaceAll("[^A-Fa-f0-9]", "").toUpperCase();
    }

    private String normalizeDeviceValue(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.trim();
    }

    private Gym resolveGym(NfcAccessValidator.ValidationResult result, UUID expectedGymId) {
        UUID gymId = expectedGymId != null
            ? expectedGymId
            : (result.gymId() != null ? result.gymId() : UUID.fromString(defaultGymId));

        return gymRepository.findById(gymId)
            .orElseThrow(() -> new BusinessException("Palestra non configurata per il bridge accessi"));
    }

    private void publishBridgeEvent(
        Access access,
        NfcAccessValidator.ValidationResult result,
        String tagUid,
        String deviceId,
        Gym gym
    ) {
        if (result.denialReason() == DenialReason.TAG_UNKNOWN) {
            saveUnknownTag(tagUid, gym);
            nfcEventPublisher.publishUnknownTag(gym.getId(), tagUid, deviceId);
            return;
        }

        nfcEventPublisher.publishAccessEvent(access, result.user(), deviceId, result.remainingEntries(), result.packageName());
    }

    private void saveUnknownTag(String tagUid, Gym gym) {
        nfcTagRepository.findByTagUid(tagUid)
            .ifPresentOrElse(tag -> {
                if (!tag.isActive()) {
                    tag.setActive(true);
                    tag.setGym(gym);
                    nfcTagRepository.save(tag);
                }
            }, () -> {
                NfcTag tag = NfcTag.builder()
                    .gym(gym)
                    .tagUid(tagUid)
                    .active(true)
                    .build();
                nfcTagRepository.save(tag);
            });
    }

    private String denialMessage(DenialReason reason) {
        if (reason == null) {
            return "Accesso negato";
        }

        return switch (reason) {
            case TAG_UNKNOWN -> "Tag NFC non riconosciuto";
            case NO_USER -> "Tag non associato a nessun cliente";
            case USER_INACTIVE -> "Cliente non attivo";
            case NO_ACTIVE_SUBSCRIPTION -> "Abbonamento non attivo";
            case NO_ACTIVE_INSURANCE -> "Assicurazione non attiva";
            case CERT_MISSING -> "Certificato medico mancante";
            case CERT_EXPIRED -> "Certificato medico scaduto";
            case PACKAGE_ENTRIES_EXHAUSTED -> "Ingressi pacchetto esauriti";
        };
    }

    @Transactional(readOnly = true)
    public List<java.util.Map<String, Object>> getCardsForBridgeSync(UUID gymId) {
        List<NfcTag> tags = nfcTagRepository.findByGymIdAndActiveTrue(gymId);
        List<java.util.Map<String, Object>> list = new java.util.ArrayList<>();

        for (NfcTag tag : tags) {
            if (tag.getUser() == null || tag.getTagUid() == null) continue;
            var user = tag.getUser();
            if (!user.isActive() || user.isDeleted()) continue;

            NfcAccessValidator.ValidationResult result = accessValidator.validate(tag.getTagUid());

            java.util.Map<String, Object> card = new java.util.HashMap<>();
            card.put("tagUid", tag.getTagUid());
            card.put("memberId", user.getId().toString());
            card.put("memberName", user.getFullName());
            card.put("accessAllowed", result.granted());
            card.put("subscriptionExpires", null);
            list.add(card);
        }
        return list;
    }

    public String getDefaultGymId() {
        return defaultGymId;
    }
}
