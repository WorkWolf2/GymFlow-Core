package com.gymflow.app.members.service;


import com.gymflow.app.access.repository.NfcTagRepository;
import com.gymflow.app.access.repository.AccessRepository;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import com.gymflow.app.members.repository.MedicalCertificateRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.shared.service.MunicipalityRegistry;
import com.gymflow.app.files.service.FileStorageService;
import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.members.entity.MedicalCertificate;
import com.gymflow.app.access.entity.NfcTag;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;
import com.gymflow.app.members.dto.UserRequest;
import com.gymflow.app.members.dto.UserResponse;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.members.repository.*;
import com.gymflow.app.subscriptions.repository.*;
import com.gymflow.app.payments.repository.*;
import com.gymflow.app.access.repository.*;
import com.gymflow.app.bookings.repository.*;
import com.gymflow.app.communications.repository.*;
import com.gymflow.app.core.gym.*;
import com.gymflow.app.core.staff.*;
import com.gymflow.app.core.audit.*;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.platform.service.EntitlementService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class UserService {

    private final UserRepository userRepository;
    private final GymRepository gymRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final MedicalCertificateRepository medicalCertificateRepository;
    private final NfcTagRepository nfcTagRepository;
    private final AccessRepository accessRepository;
    private final FileStorageService fileStorageService;
    private final AuditService auditService;
    private final FiscalCodeService fiscalCodeService;

    @Autowired(required = false)
    private GymCounterService gymCounterService;

    @Autowired(required = false)
    private EntitlementService entitlementService;

    @Transactional(readOnly = true)
    public Page<UserResponse> list(String search, Pageable pageable) {
        return list(search, null, null, pageable);
    }

    @Transactional(readOnly = true)
    public Page<UserResponse> list(String search, Boolean withoutNfc, Pageable pageable) {
        return list(search, withoutNfc, null, pageable);
    }

    @Transactional(readOnly = true)
    public Page<UserResponse> list(String search, Boolean withoutNfc, String status, Pageable pageable) {
        UUID gymId = currentGymId();
        String cleanSearch = (search != null && !search.isBlank()) ? search.trim() : null;

        // Map status filter
        Boolean filterWithoutNfc = Boolean.TRUE.equals(withoutNfc) || "WITHOUT_NFC".equalsIgnoreCase(status);
        Boolean filterHasNfc = "HAS_NFC".equalsIgnoreCase(status) ? Boolean.TRUE : null;
        Boolean filterActiveSub = "ACTIVE_SUB".equalsIgnoreCase(status) ? Boolean.TRUE : null;
        Boolean filterExpiredSub = "EXPIRED_SUB".equalsIgnoreCase(status) ? Boolean.TRUE : null;
        Boolean filterValidCert = "VALID_CERT".equalsIgnoreCase(status) ? Boolean.TRUE : null;
        Boolean filterExpiredCert = "EXPIRED_CERT".equalsIgnoreCase(status) ? Boolean.TRUE : null;

        LocalDate today = LocalDate.now();
        Page<User> usersPage;

        if (cleanSearch == null) {
            // When no search query is specified, use the direct query without any LIKE conditions
            usersPage = userRepository.findAllByGymFiltered(
                gymId, filterHasNfc, filterWithoutNfc, filterActiveSub, filterExpiredSub, filterValidCert, filterExpiredCert,
                today, pageable
            );
        } else {
            String s = cleanSearch;
            Long exactCode = null;
            // Support explicit prefixes: #34, id:34, id: 34, cod: 34, codice: 34
            String strippedPrefix = s.replaceAll("^(?i)(id:|cod:|codice:|#)\\s*", "").trim();
            if (strippedPrefix.matches("^\\d+$")) {
                try {
                    exactCode = Long.parseLong(strippedPrefix);
                } catch (NumberFormatException ignored) {}
            }

            // Phone search rules:
            // 1. Explicit phone prefix (tel:, phone:)
            // 2. Starts with '+'
            // 3. Digits >= 5 (so "34" or "12" NEVER matches phone numbers)
            boolean hasPhone = false;
            String phonePattern = "";
            String digitsOnly = s.replaceAll("\\D", "");
            if (s.toLowerCase().startsWith("tel:") || s.toLowerCase().startsWith("phone:")) {
                hasPhone = true;
                phonePattern = "%" + s.replaceAll("^(?i)(tel:|phone:)\\s*", "").replaceAll("[\\s\\-\\(\\)]", "").toLowerCase() + "%";
            } else if (s.startsWith("+")) {
                hasPhone = true;
                phonePattern = "%" + s.replaceAll("[\\s\\-\\(\\)]", "").toLowerCase() + "%";
            } else if (digitsOnly.length() >= 5) {
                hasPhone = true;
                phonePattern = "%" + digitsOnly + "%";
            }

            // Lowercase string for generic text search (names, email, CF, etc.)
            String searchLower = strippedPrefix.isEmpty() ? s.toLowerCase() : (s.startsWith("#") || s.toLowerCase().startsWith("id:") ? strippedPrefix.toLowerCase() : s.toLowerCase());
            String searchPattern = "%" + searchLower + "%";
            String namePrefixPattern = searchLower + "%";
            String codePrefixPattern = (exactCode != null ? exactCode.toString() : s) + "%";

            // Multi-word name search (e.g. "Mario Rossi" or "Rossi Mario")
            boolean hasWords = false;
            String w1Pattern = "";
            String w2Pattern = "";
            String[] words = s.split("\\s+");
            if (words.length >= 2) {
                hasWords = true;
                w1Pattern = "%" + words[0].toLowerCase() + "%";
                w2Pattern = "%" + words[words.length - 1].toLowerCase() + "%";
            }

            // Strip incoming sort so the JPQL relevance sorting takes priority
            Pageable queryPageable = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize());

            usersPage = userRepository.searchByGymFiltered(
                gymId, searchLower, searchPattern, namePrefixPattern, codePrefixPattern, exactCode,
                hasPhone, phonePattern, hasWords, w1Pattern, w2Pattern,
                filterHasNfc, filterWithoutNfc, filterActiveSub, filterExpiredSub, filterValidCert, filterExpiredCert,
                today, queryPageable
            );
        }

        return usersPage.map(u -> {
            try {
                return toResponse(u);
            } catch (Exception ex) {
                log.error("Errore critico durante la mappatura dell'utente {} (ID: {}) in UserResponse: {}",
                    u.getFullName(), u.getId(), ex.getMessage(), ex);
                throw ex;
            }
        });
    }

    @Transactional
    public UserResponse create(UserRequest request) {
        UUID gymId = currentGymId();
        if (entitlementService != null) {
            entitlementService.checkActiveMemberQuota(gymId);
        }
        Gym gym = gymRepository.findById(gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("Gym", gymId));

        long clientCode = gymCounterService != null
            ? gymCounterService.nextClientCode(gymId)
            : userRepository.nextClientCode();

        User user = User.builder()
            .clientCode(clientCode)
            .gym(gym)
            .firstName(normalizePersonName(request.firstName()))
            .lastName(normalizePersonName(request.lastName()))
            .email(request.email())
            .phone(request.phone())
            .birthDate(request.birthDate())
            .birthPlace(request.birthPlace())
            .birthProvince(normalizeBirthProvince(request.birthProvince()))
            .sex(fiscalCodeService.normalizeSex(request.sex()))
            .fiscalCode(resolveFiscalCode(request, null))
            .address(request.address())
            .parentName(request.parentName())
            .parentFiscalCode(request.parentFiscalCode() != null ? request.parentFiscalCode().trim().toUpperCase() : null)
            .notes(request.notes())
            .build();

        User saved = userRepository.save(user);
        auditService.log("USER_CREATED", "User", saved.getId().toString());
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public UserResponse getById(UUID id) {
        return toResponse(findUser(id));
    }

    @Transactional
    public UserResponse update(UUID id, UserRequest request) {
        User user = findUser(id);
        user.setFirstName(normalizePersonName(request.firstName()));
        user.setLastName(normalizePersonName(request.lastName()));
        user.setEmail(request.email());
        user.setPhone(request.phone());
        user.setBirthDate(request.birthDate());
        user.setBirthPlace(request.birthPlace());
        user.setBirthProvince(normalizeBirthProvince(request.birthProvince()));
        user.setSex(fiscalCodeService.normalizeSex(request.sex()));
        user.setFiscalCode(resolveFiscalCode(request, user));
        user.setAddress(request.address());
        user.setParentName(request.parentName());
        user.setParentFiscalCode(request.parentFiscalCode() != null ? request.parentFiscalCode().trim().toUpperCase() : null);
        user.setNotes(request.notes());
        auditService.log("USER_UPDATED", "User", id.toString());
        return toResponse(userRepository.save(user));
    }

    @Transactional
    public void delete(UUID id) {
        User user = findUser(id);
        user.setDeletedAt(LocalDateTime.now());
        user.setActive(false);
        userRepository.save(user);
        auditService.log("USER_DELETED", "User", id.toString());
    }

    @Transactional
    public UserResponse uploadAvatar(UUID id, MultipartFile file) {
        User user = findUser(id);
        String path = fileStorageService.store(file, fileStorageService.tenantPrefix(user.getGym().getId(), "avatars", id));
        user.setAvatarPath(path);
        auditService.log("USER_AVATAR_UPDATED", "User", id.toString());
        return toResponse(userRepository.save(user));
    }

    @Transactional
    public UserResponse saveSignature(UUID id, MultipartFile signaturePng) {
        User user = findUser(id);
        String path = fileStorageService.store(signaturePng, fileStorageService.tenantPrefix(user.getGym().getId(), "signatures", id));
        user.setSignaturePath(path);
        auditService.log("USER_SIGNATURE_UPDATED", "User", id.toString());
        return toResponse(userRepository.save(user));
    }

    @Transactional
    public UserResponse uploadDocuments(UUID id, MultipartFile front, MultipartFile back) {
        User user = findUser(id);
        if (front != null && !front.isEmpty()) {
            String path = fileStorageService.store(front, "documents/" + id + "/front");
            user.setDocFrontPath(path);
        }
        if (back != null && !back.isEmpty()) {
            String path = fileStorageService.store(back, "documents/" + id + "/back");
            user.setDocBackPath(path);
        }
        auditService.log("USER_DOCUMENTS_UPDATED", "User", id.toString());
        return toResponse(userRepository.save(user));
    }

    @Transactional
    public UserResponse saveCertificate(UUID id, MultipartFile file,
                                        LocalDate issuedDate, LocalDate expiryDate, String notes) {
        User user = findUser(id);
        boolean hasFile = file != null && !file.isEmpty();

        if (!hasFile && expiryDate == null) {
            throw new BusinessException("Indicare la data di scadenza o caricare un file");
        }

        MedicalCertificate cert = medicalCertificateRepository
            .findFirstByUser_IdAndDeletedAtIsNullOrderByExpiryDateDesc(user.getId())
            .orElse(MedicalCertificate.builder().user(user).build());

        if (issuedDate != null) {
            cert.setIssuedDate(issuedDate);
        } else if (cert.getIssuedDate() == null) {
            cert.setIssuedDate(LocalDate.now());
        }

        if (expiryDate != null) {
            cert.setExpiryDate(expiryDate);
        } else if (cert.getExpiryDate() == null) {
            cert.setExpiryDate(cert.getIssuedDate() != null ? cert.getIssuedDate().plusYears(1) : LocalDate.now().plusYears(1));
        }

        if (cert.getExpiryDate().isBefore(cert.getIssuedDate())) {
            throw new BusinessException("La data di scadenza deve essere successiva alla data di emissione");
        }

        if (notes != null && !notes.isBlank()) {
            cert.setNotes(notes.trim());
        }

        if (hasFile) {
            cert.setFilePath(fileStorageService.store(file, "certificates/" + id));
        }

        medicalCertificateRepository.save(cert);
        auditService.log("CERTIFICATE_SAVED", "User", id.toString());
        return toResponse(user);
    }

    private User findUser(UUID id) {
        UUID gymId = currentGymId();
        return userRepository.findByIdAndGymIdAndDeletedAtIsNull(id, gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("User", id));
    }

    private String normalizePersonName(String value) {
        String normalized = value.trim().toLowerCase(Locale.ITALIAN);
        return normalized.substring(0, 1).toUpperCase(Locale.ITALIAN) + normalized.substring(1);
    }

    public UserResponse toResponse(User u) {
        boolean hasActiveSub = false;
        try {
            hasActiveSub = !subscriptionRepository
                .findActiveByUserAndType(u.getId(), SubscriptionTypeEnum.ABBONAMENTO, LocalDate.now())
                .isEmpty();
        } catch (Exception ex) {
            log.warn("Impossibile verificare abbonamento attivo per utente {}: {}", u.getId(), ex.getMessage());
        }

        var certOpt = medicalCertificateRepository
            .findFirstByUser_IdAndDeletedAtIsNullOrderByExpiryDateDesc(u.getId());

        MedicalCertificate.Status certStatus = certOpt
            .map(MedicalCertificate::getStatus)
            .orElse(MedicalCertificate.Status.MISSING);

        boolean hasCertificate = certOpt.isPresent();

        String nfcUid = nfcTagRepository.findFirstByUserIdAndActiveTrueOrderByCreatedAtDesc(u.getId())
            .map(NfcTag::getTagUid)
            .orElse(null);

        List<com.gymflow.app.members.dto.UserPackageInfo> activePackages = java.util.Collections.emptyList();
        try {
            activePackages = subscriptionRepository
                .findActiveByUserAndType(u.getId(), SubscriptionTypeEnum.PACCHETTO, LocalDate.now())
                .stream()
                .filter(s -> s != null && s.getSubscriptionType() != null && (s.getRemainingEntries() == null || s.getRemainingEntries() > 0))
                .map(s -> new com.gymflow.app.members.dto.UserPackageInfo(
                    s.getId(),
                    s.getSubscriptionType().getName() != null ? s.getSubscriptionType().getName() : "Pacchetto",
                    s.getSubscriptionType().getColor() != null ? s.getSubscriptionType().getColor() : "#6366f1",
                    s.getStartDate(),
                    s.getEndDate(),
                    s.getTotalEntries(),
                    s.getRemainingEntries()
                ))
                .toList();
        } catch (Exception ex) {
            log.warn("Impossibile caricare pacchetti per utente {}: {}", u.getId(), ex.getMessage());
        }

        var prediction = computeReturnPrediction(u, hasActiveSub || !activePackages.isEmpty(), certStatus);

        return new UserResponse(
            u.getId(), u.getClientCode(), u.getFirstName(), u.getLastName(), u.getFullName(),
            u.getEmail(), u.getPhone(), u.getBirthDate(), u.getBirthPlace(), u.getBirthProvince(), u.getSex(), u.getFiscalCode(),
            u.getAddress(), u.getParentName(), u.getParentFiscalCode(), u.isMinor(),
            u.getNotes(), fileUrl(u.getAvatarPath()), fileUrl(u.getDocFrontPath()), fileUrl(u.getDocBackPath()), u.isActive(),
            u.getCreatedAt(), hasActiveSub, certStatus, hasCertificate,
            certOpt.map(MedicalCertificate::getIssuedDate).orElse(null),
            certOpt.map(MedicalCertificate::getExpiryDate).orElse(null),
            certOpt.map(MedicalCertificate::getFilePath).map(this::fileUrl).orElse(null),
            nfcUid,
            prediction.lastAccessTime(),
            prediction.daysSinceLastAccess(),
            prediction.timeAgoText(),
            prediction,
            activePackages
        );
    }

    private com.gymflow.app.reports.dto.ClientReturnPredictionResponse computeReturnPrediction(
            User u, boolean hasActiveSub, MedicalCertificate.Status certStatus) {
        var lastAccessOpt = accessRepository.findFirstByUserIdAndGrantedTrueOrderByAccessTimeDesc(u.getId());
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime lastAccessTime = lastAccessOpt.map(com.gymflow.app.access.entity.Access::getAccessTime).orElse(null);

        Long daysSince = null;
        String timeAgoText;

        if (lastAccessTime != null) {
            daysSince = java.time.Duration.between(lastAccessTime, now).toDays();
            if (daysSince == 0) {
                timeAgoText = "Oggi (" + lastAccessTime.format(java.time.format.DateTimeFormatter.ofPattern("HH:mm")) + ")";
            } else if (daysSince == 1) {
                timeAgoText = "Ieri (" + lastAccessTime.format(java.time.format.DateTimeFormatter.ofPattern("HH:mm")) + ")";
            } else if (daysSince <= 30) {
                timeAgoText = daysSince + " giorni fa";
            } else if (daysSince <= 60) {
                timeAgoText = (daysSince / 7) + " settimane fa (" + daysSince + " giorni)";
            } else {
                timeAgoText = (daysSince / 30) + " mesi fa (" + daysSince + " giorni)";
            }
        } else {
            timeAgoText = "Nessun ingresso registrato";
        }

        LocalDateTime thirtyDaysAgo = now.minusDays(30);
        long accessesLast30Days = accessRepository.countByUserIdAndGrantedTrueAndAccessTimeAfter(u.getId(), thirtyDaysAgo);

        int score = 50;
        List<String> factors = new java.util.ArrayList<>();

        if (lastAccessTime == null) {
            Long daysSinceCreated = u.getCreatedAt() != null ? java.time.Duration.between(u.getCreatedAt(), now).toDays() : 30L;
            if (daysSinceCreated <= 7) {
                score = 75;
                factors.add("Nuovo iscritto negli ultimi 7 giorni");
            } else {
                score = 15;
                factors.add("Nessun ingresso registrato dall'iscrizione");
            }
        } else {
            if (daysSince == 0) {
                score = 98;
                factors.add("Ingresso registrato oggi");
            } else if (daysSince == 1) {
                score = 92;
                factors.add("Ultimo ingresso registrato ieri");
            } else if (daysSince <= 3) {
                score = 85;
                factors.add("Presente in palestra " + daysSince + " giorni fa");
            } else if (daysSince <= 7) {
                score = 75;
                factors.add("Ultimo ingresso " + daysSince + " giorni fa");
            } else if (daysSince <= 14) {
                score = 55;
                factors.add("Assente da oltre 1 settimana (" + daysSince + " giorni)");
            } else if (daysSince <= 30) {
                score = 35;
                factors.add("Assente da oltre 2 settimane (" + daysSince + " giorni)");
            } else if (daysSince <= 60) {
                score = 18;
                factors.add("Assente da oltre 1 mese (" + daysSince + " giorni)");
            } else {
                score = 5;
                factors.add("Assente da più di 2 mesi (" + daysSince + " giorni)");
            }
        }

        if (accessesLast30Days >= 12) {
            score += 10;
            factors.add("Alta frequenza: " + accessesLast30Days + " ingressi negli ultimi 30 giorni");
        } else if (accessesLast30Days >= 6) {
            score += 5;
            factors.add("Buona frequenza: " + accessesLast30Days + " ingressi negli ultimi 30 giorni");
        } else if (accessesLast30Days > 0) {
            score += 2;
            factors.add(accessesLast30Days + " ingressi negli ultimi 30 giorni");
        } else if (lastAccessTime != null) {
            score -= 10;
            factors.add("Nessun ingresso negli ultimi 30 giorni");
        }

        if (hasActiveSub) {
            score += 5;
            factors.add("Abbonamento attivo");
        } else {
            score -= 20;
            factors.add("Abbonamento non attivo o scaduto");
        }

        if (certStatus == MedicalCertificate.Status.VALID) {
            factors.add("Certificato medico valido");
        } else if (certStatus == MedicalCertificate.Status.EXPIRING_SOON) {
            factors.add("Certificato medico in scadenza");
        } else {
            score -= 5;
            factors.add("Certificato medico scaduto o mancante");
        }

        score = Math.max(0, Math.min(100, score));

        int activeBlocks;
        String level;
        String label;
        String color;
        String badgeClass;

        if (score >= 80) {
            activeBlocks = 5;
            level = "VERY_HIGH";
            label = "Il cliente torna";
            color = "#10b981";
            badgeClass = "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20";
        } else if (score >= 60) {
            activeBlocks = 4;
            level = "HIGH";
            label = "Probabile ritorno";
            color = "#84cc16";
            badgeClass = "bg-lime-500/10 text-lime-400 border border-lime-500/20";
        } else if (score >= 40) {
            activeBlocks = 3;
            level = "MEDIUM";
            label = "Frequenza incerta";
            color = "#eab308";
            badgeClass = "bg-yellow-500/10 text-yellow-400 border border-yellow-500/20";
        } else if (score >= 20) {
            activeBlocks = 2;
            level = "LOW";
            label = "A rischio abbandono";
            color = "#f97316";
            badgeClass = "bg-orange-500/10 text-orange-400 border border-orange-500/20";
        } else {
            activeBlocks = 1;
            level = "VERY_LOW";
            label = "Il cliente non torna";
            color = "#ef4444";
            badgeClass = "bg-red-500/10 text-red-400 border border-red-500/20";
        }

        return new com.gymflow.app.reports.dto.ClientReturnPredictionResponse(
            score, level, label, color, badgeClass, activeBlocks,
            lastAccessTime, daysSince, timeAgoText, accessesLast30Days, factors
        );
    }

    private String fileUrl(String objectName) {
        if (objectName == null || objectName.isBlank()) {
            return null;
        }
        String url = fileStorageService.getPresignedUrl(objectName);
        return url != null ? url : objectName;
    }

    private String resolveFiscalCode(UserRequest request, User existing) {
        String provided = fiscalCodeService.normalizeFiscalCode(request.fiscalCode());
        if (provided != null) {
            return provided;
        }

        String birthProvince = normalizeBirthProvince(request.birthProvince());
        if (birthProvince == null && existing != null) {
            birthProvince = existing.getBirthProvince();
        }

        return fiscalCodeService.generate(
            request.firstName(),
            request.lastName(),
            request.birthDate(),
            request.sex(),
            request.birthPlace(),
            birthProvince
        ).orElse(existing != null ? existing.getFiscalCode() : null);
    }

    private String normalizeBirthProvince(String birthProvince) {
        return MunicipalityRegistry.normalizeProvinceSigla(birthProvince).orElse(null);
    }

    private UUID currentGymId() {
        StaffUserDetails details = (StaffUserDetails)
            SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return details.getGymId();
    }
}
