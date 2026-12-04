package com.gymflow.app.access.service;

import com.gymflow.app.access.entity.GymDevice;
import com.gymflow.app.access.repository.GymDeviceRepository;
import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class GymDeviceService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final String KEY_PREFIX = "gf_dev_";

    private final GymDeviceRepository gymDeviceRepository;
    private final GymRepository gymRepository;
    private final AuditService auditService;

    @Transactional
    public Optional<GymDevice> authenticate(String rawApiKey) {
        if (rawApiKey == null || rawApiKey.isBlank()) {
            return Optional.empty();
        }
        String hash = sha256Hex(rawApiKey.trim());
        Optional<GymDevice> found = gymDeviceRepository.findByApiKeyHashAndActiveTrue(hash);
        found.ifPresent(device -> {
            device.setLastSeenAt(OffsetDateTime.now());
            gymDeviceRepository.save(device);
        });
        return found;
    }

    @Transactional(readOnly = true)
    public List<DeviceSummary> listByGym(UUID gymId) {
        return gymDeviceRepository.findByGymIdOrderByCreatedAtDesc(gymId).stream()
            .map(DeviceSummary::from)
            .toList();
    }

    @Transactional
    public CreatedDevice create(UUID gymId, String deviceName, String deviceType) {
        if (deviceName == null || deviceName.isBlank()) {
            throw new BusinessException("Nome dispositivo obbligatorio");
        }
        Gym gym = gymRepository.findById(gymId)
            .orElseThrow(() -> new ResourceNotFoundException("Palestra non trovata: " + gymId));

        String rawKey = generateRawKey();
        String prefix = rawKey.substring(0, Math.min(16, rawKey.length()));
        String type = (deviceType == null || deviceType.isBlank()) ? "BRIDGE_WS" : deviceType.trim().toUpperCase();

        GymDevice device = GymDevice.builder()
            .gym(gym)
            .deviceName(deviceName.trim())
            .deviceType(type)
            .apiKeyHash(sha256Hex(rawKey))
            .apiKeyPrefix(prefix)
            .active(true)
            .build();
        GymDevice saved = gymDeviceRepository.save(device);

        auditService.log("GYM_DEVICE_CREATED", "GymDevice", saved.getId().toString(), null,
            Map.of("deviceName", saved.getDeviceName(), "deviceType", saved.getDeviceType()));

        return new CreatedDevice(DeviceSummary.from(saved), rawKey);
    }

    @Transactional
    public void revoke(UUID gymId, UUID deviceId) {
        GymDevice device = gymDeviceRepository.findByIdAndGymId(deviceId, gymId)
            .orElseThrow(() -> new ResourceNotFoundException("Dispositivo non trovato: " + deviceId));
        device.setActive(false);
        gymDeviceRepository.save(device);

        auditService.log("GYM_DEVICE_REVOKED", "GymDevice", device.getId().toString(),
            Map.of("active", true), Map.of("active", false));
    }

    public static String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private String generateRawKey() {
        byte[] bytes = new byte[24];
        SECURE_RANDOM.nextBytes(bytes);
        return KEY_PREFIX + HexFormat.of().formatHex(bytes);
    }

    public record DeviceSummary(
        UUID id,
        String deviceName,
        String deviceType,
        String apiKeyPrefix,
        boolean active,
        OffsetDateTime lastSeenAt
    ) {
        public static DeviceSummary from(GymDevice d) {
            return new DeviceSummary(
                d.getId(),
                d.getDeviceName(),
                d.getDeviceType(),
                d.getApiKeyPrefix(),
                d.isActive(),
                d.getLastSeenAt()
            );
        }
    }

    public record CreatedDevice(DeviceSummary device, String apiKey) {}
}
