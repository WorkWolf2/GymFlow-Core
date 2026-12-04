package com.gymflow.app.members.service;

import com.gymflow.app.access.entity.NfcTag;
import com.gymflow.app.access.repository.NfcTagRepository;
import com.gymflow.app.bookings.entity.Reservation;
import com.gymflow.app.bookings.repository.ReservationRepository;
import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.files.service.FileStorageService;
import com.gymflow.app.members.entity.MedicalCertificate;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.MedicalCertificateRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class GdprAnonymizationService {

    private static final int MIN_RETENTION_DAYS = 30;

    private final GymRepository gymRepository;
    private final UserRepository userRepository;
    private final MedicalCertificateRepository medicalCertificateRepository;
    private final NfcTagRepository nfcTagRepository;
    private final ReservationRepository reservationRepository;
    private final FileStorageService fileStorageService;
    private final AuditService auditService;
    private final TransactionTemplate transactionTemplate;

    @Value("${gdpr.anonymization.enabled:true}")
    private boolean enabled = true;

    @Value("${gdpr.anonymization.retention-days:365}")
    private int defaultRetentionDays = 365;

    @Scheduled(cron = "${gdpr.anonymization.cron:0 0 4 * * *}")
    public void anonymizeExpiredDeletedUsers() {
        if (!enabled) {
            log.debug("GDPR anonymization job is disabled");
            return;
        }

        List<Gym> gyms = gymRepository.findAll();
        for (Gym gym : gyms) {
            try {
                TenantContext.runInTenant(gym.getId(), () -> processGymAnonymization(gym));
            } catch (Exception e) {
                log.error("GDPR anonymization failed for gym={}", gym.getId(), e);
            }
        }
    }

    private void processGymAnonymization(Gym gym) {
        int retentionDays = resolveRetentionDays(gym);
        LocalDateTime cutoff = LocalDateTime.now().minusDays(retentionDays);
        List<User> candidates = userRepository.findByGymIdAndDeletedAtBeforeAndAnonymizedAtIsNull(gym.getId(), cutoff);
        if (candidates.isEmpty()) {
            return;
        }
        log.info("GDPR anonymization: found {} expired deleted users for gym={} (retentionDays={})",
            candidates.size(), gym.getId(), retentionDays);
        for (User user : candidates) {
            try {
                anonymizeUser(user);
            } catch (Exception e) {
                log.error("GDPR anonymization failed for user={} in gym={}", user.getId(), gym.getId(), e);
            }
        }
    }

    public void anonymizeUser(User user) {
        if (user == null || user.getAnonymizedAt() != null) {
            return;
        }

        UUID gymId = user.getGym().getId();
        UUID userId = user.getId();
        List<String> filesToDelete = new ArrayList<>();

        transactionTemplate.executeWithoutResult(status -> {
            LocalDateTime now = LocalDateTime.now();

            collectIfPresent(filesToDelete, user.getAvatarPath());
            collectIfPresent(filesToDelete, user.getDocFrontPath());
            collectIfPresent(filesToDelete, user.getDocBackPath());
            collectIfPresent(filesToDelete, user.getSignaturePath());

            List<MedicalCertificate> certificates = medicalCertificateRepository.findByUserIdAndUserGymId(userId, gymId);
            for (MedicalCertificate cert : certificates) {
                collectIfPresent(filesToDelete, cert.getFilePath());
                cert.setFilePath(null);
                cert.setNotes(null);
                if (cert.getDeletedAt() == null) {
                    cert.setDeletedAt(now);
                }
            }
            if (!certificates.isEmpty()) {
                medicalCertificateRepository.saveAll(certificates);
            }

            String shortId = userId.toString().substring(0, 8);
            String deletedMarker = "DELETED_" + shortId;
            user.setFirstName("DELETED");
            user.setLastName(deletedMarker);
            user.setEmail(deletedMarker);
            user.setFiscalCode(deletedMarker);
            user.setPhone(null);
            user.setBirthDate(null);
            user.setBirthPlace(null);
            user.setBirthProvince(null);
            user.setSex(null);
            user.setAddress(null);
            user.setParentName(null);
            user.setParentFiscalCode(null);
            user.setNotes(null);
            user.setAvatarPath(null);
            user.setDocFrontPath(null);
            user.setDocBackPath(null);
            user.setSignaturePath(null);
            user.setActive(false);
            user.setAnonymizedAt(now);
            userRepository.save(user);

            List<NfcTag> nfcTags = nfcTagRepository.findAllByUserIdAndGymId(userId, gymId);
            if (!nfcTags.isEmpty()) {
                for (NfcTag tag : nfcTags) {
                    tag.setUser(null);
                    tag.setActive(false);
                }
                nfcTagRepository.saveAll(nfcTags);
            }

            List<Reservation> reservations = reservationRepository
                .findByUserIdAndGymIdOrderByReservationDateDescTimeSlotDesc(userId, gymId);
            if (!reservations.isEmpty()) {
                for (Reservation reservation : reservations) {
                    reservation.setGuestName(null);
                    reservation.setGuestPhone(null);
                    reservation.setGuestEmail(null);
                    reservation.setNotes(null);
                }
                reservationRepository.saveAll(reservations);
            }

            auditService.logSystem(gymId, "USER_ANONYMIZED", "User", userId.toString());
        });

        for (String path : filesToDelete) {
            deleteFileSafely(path);
        }
        log.info("GDPR anonymized user={} in gym={}", userId, gymId);
    }

    private void collectIfPresent(List<String> paths, String path) {
        if (path != null && !path.isBlank()) {
            paths.add(path);
        }
    }

    int resolveRetentionDays(Gym gym) {
        Map<String, Object> settings = gym.getSettings();
        if (settings != null && settings.containsKey("gdprRetentionDays")) {
            Object raw = settings.get("gdprRetentionDays");
            if (raw instanceof Number number) {
                return Math.max(MIN_RETENTION_DAYS, number.intValue());
            }
            if (raw instanceof String str && !str.isBlank()) {
                try {
                    return Math.max(MIN_RETENTION_DAYS, Integer.parseInt(str.trim()));
                } catch (NumberFormatException ignored) {
                    log.warn("Invalid gdprRetentionDays setting '{}' for gym={}", str, gym.getId());
                }
            }
        }
        return Math.max(MIN_RETENTION_DAYS, defaultRetentionDays);
    }

    private void deleteFileSafely(String path) {
        if (path == null || path.isBlank()) {
            return;
        }
        try {
            fileStorageService.delete(path);
        } catch (Exception e) {
            log.warn("GDPR anonymization: failed to delete file '{}' ({})", path, e.getMessage());
        }
    }
}
