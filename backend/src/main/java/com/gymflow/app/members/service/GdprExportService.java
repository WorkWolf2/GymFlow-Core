package com.gymflow.app.members.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gymflow.app.access.entity.Access;
import com.gymflow.app.access.entity.NfcTag;
import com.gymflow.app.access.repository.AccessRepository;
import com.gymflow.app.access.repository.NfcTagRepository;
import com.gymflow.app.bookings.entity.Reservation;
import com.gymflow.app.bookings.repository.ReservationRepository;
import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.files.service.FileStorageService;
import com.gymflow.app.members.entity.MedicalCertificate;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.MedicalCertificateRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.payments.entity.Payment;
import com.gymflow.app.payments.entity.Receipt;
import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.payments.repository.ReceiptRepository;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@Service
@RequiredArgsConstructor
@Slf4j
public class GdprExportService {

    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final PaymentRepository paymentRepository;
    private final ReceiptRepository receiptRepository;
    private final MedicalCertificateRepository medicalCertificateRepository;
    private final AccessRepository accessRepository;
    private final ReservationRepository reservationRepository;
    private final NfcTagRepository nfcTagRepository;
    private final FileStorageService fileStorageService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public record ExportResult(String filename, byte[] zipBytes) {}

    public record ExportFileRef(String storagePath, String prefix) {}

    public record PreparedExport(String filename, byte[] memberDataJson, List<ExportFileRef> files) {}

    @Transactional
    public PreparedExport prepareExport(UUID userId, UUID gymId) {
        User user = userRepository.findByIdAndGymId(userId, gymId)
            .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));

        if (user.getAnonymizedAt() != null) {
            throw new BusinessException("Cannot export data for an already anonymized user");
        }

        List<Subscription> subscriptions = subscriptionRepository
            .findByUserIdAndUserGymIdAndDeletedAtIsNullOrderByStartDateDesc(userId, gymId);
        List<Payment> payments = paymentRepository
            .findByUserIdAndGymIdAndDeletedAtIsNullOrderByPaymentDateDesc(userId, gymId);
        List<Receipt> receipts = receiptRepository
            .findByUserIdAndGymIdAndDeletedAtIsNullOrderByIssueDateDescReceiptNumberDesc(userId, gymId);
        List<MedicalCertificate> certificates = medicalCertificateRepository
            .findActiveByUserAndGymId(userId, gymId);
        List<Access> accessLogs = accessRepository
            .findByUserIdAndGymIdOrderByAccessTimeDesc(userId, gymId);
        List<Reservation> reservations = reservationRepository
            .findByUserIdAndGymIdOrderByReservationDateDescTimeSlotDesc(userId, gymId);
        List<NfcTag> nfcTags = nfcTagRepository
            .findAllByUserIdAndGymId(userId, gymId);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("exportedAt", Instant.now().toString());
        payload.put("profile", mapProfile(user));
        payload.put("subscriptions", subscriptions.stream().map(this::mapSubscription).toList());
        payload.put("payments", payments.stream().map(this::mapPayment).toList());
        payload.put("receipts", receipts.stream().map(this::mapReceipt).toList());
        payload.put("medicalCertificates", certificates.stream().map(this::mapCertificate).toList());
        payload.put("accessLogs", accessLogs.stream().map(this::mapAccess).toList());
        payload.put("reservations", reservations.stream().map(this::mapReservation).toList());
        payload.put("nfcTags", nfcTags.stream().map(this::mapNfcTag).toList());

        byte[] jsonBytes;
        try {
            jsonBytes = objectMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(payload);
        } catch (IOException e) {
            throw new BusinessException("Failed to serialize member data export JSON: " + e.getMessage());
        }

        List<ExportFileRef> files = new ArrayList<>();
        addFileRef(files, user.getAvatarPath(), "avatar");
        addFileRef(files, user.getDocFrontPath(), "doc-front");
        addFileRef(files, user.getDocBackPath(), "doc-back");
        addFileRef(files, user.getSignaturePath(), "signature");
        for (MedicalCertificate cert : certificates) {
            addFileRef(files, cert.getFilePath(), "medical-cert-" + cert.getId());
        }
        for (Receipt receipt : receipts) {
            addFileRef(files, receipt.getPdfStoragePath(), "receipt-" + receipt.getId());
        }

        auditService.log("USER_DATA_EXPORTED", "User", userId.toString());

        String codePart = user.getClientCode() != null ? user.getClientCode().toString() : userId.toString().substring(0, 8);
        String filename = "member-export-" + codePart + ".zip";
        return new PreparedExport(filename, jsonBytes, List.copyOf(files));
    }

    public void writeZip(PreparedExport plan, OutputStream out) throws IOException {
        try (ZipOutputStream zos = new ZipOutputStream(out)) {
            zos.putNextEntry(new ZipEntry("member-data.json"));
            zos.write(plan.memberDataJson());
            zos.closeEntry();

            Set<String> usedEntries = new HashSet<>();
            for (ExportFileRef ref : plan.files()) {
                addFileToZip(zos, usedEntries, ref.storagePath(), ref.prefix());
            }

            zos.finish();
            zos.flush();
        }
    }

    @Transactional
    public ExportResult exportUserDataZip(UUID userId, UUID gymId) {
        PreparedExport plan = prepareExport(userId, gymId);
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            writeZip(plan, baos);
            return new ExportResult(plan.filename(), baos.toByteArray());
        } catch (IOException e) {
            throw new BusinessException("Failed to generate member data export ZIP: " + e.getMessage());
        }
    }

    private void addFileRef(List<ExportFileRef> files, String storagePath, String prefix) {
        if (storagePath != null && !storagePath.isBlank()) {
            files.add(new ExportFileRef(storagePath, prefix));
        }
    }

    private void addFileToZip(ZipOutputStream zos, Set<String> usedEntries, String storagePath, String prefix) {
        if (storagePath == null || storagePath.isBlank()) {
            return;
        }
        try (InputStream is = fileStorageService.get(storagePath)) {
            if (is == null) {
                log.warn("GDPR export: file stream is null for storagePath={}", storagePath);
                return;
            }
            String baseName = extractSafeBasename(storagePath);
            String entryName = "files/" + prefix + "_" + baseName;
            if (!usedEntries.add(entryName)) {
                entryName = "files/" + prefix + "_" + UUID.randomUUID().toString().substring(0, 6) + "_" + baseName;
                usedEntries.add(entryName);
            }
            zos.putNextEntry(new ZipEntry(entryName));
            is.transferTo(zos);
            zos.closeEntry();
        } catch (Exception e) {
            log.warn("GDPR export: could not include file '{}' in ZIP ({})", storagePath, e.getMessage());
        }
    }

    private String extractSafeBasename(String storagePath) {
        String clean = storagePath.startsWith("local:") ? storagePath.substring(6) : storagePath;
        int lastSlash = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'));
        String name = lastSlash >= 0 ? clean.substring(lastSlash + 1) : clean;
        String sanitized = name.replaceAll("[^a-zA-Z0-9._-]", "_");
        return sanitized.isBlank() ? "file" : sanitized;
    }

    private Map<String, Object> mapProfile(User user) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", user.getId());
        m.put("clientCode", user.getClientCode());
        m.put("firstName", user.getFirstName());
        m.put("lastName", user.getLastName());
        m.put("email", user.getEmail());
        m.put("phone", user.getPhone());
        m.put("birthDate", user.getBirthDate());
        m.put("birthPlace", user.getBirthPlace());
        m.put("birthProvince", user.getBirthProvince());
        m.put("sex", user.getSex());
        m.put("fiscalCode", user.getFiscalCode());
        m.put("address", user.getAddress());
        m.put("parentName", user.getParentName());
        m.put("parentFiscalCode", user.getParentFiscalCode());
        m.put("notes", user.getNotes());
        m.put("active", user.isActive());
        m.put("createdAt", user.getCreatedAt());
        m.put("updatedAt", user.getUpdatedAt());
        m.put("deletedAt", user.getDeletedAt());
        return m;
    }

    private Map<String, Object> mapSubscription(Subscription s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("subscriptionTypeName", s.getSubscriptionType() != null ? s.getSubscriptionType().getName() : null);
        m.put("subscriptionType", s.getSubscriptionType() != null && s.getSubscriptionType().getType() != null
            ? s.getSubscriptionType().getType().name() : null);
        m.put("startDate", s.getStartDate());
        m.put("endDate", s.getEndDate());
        m.put("price", s.getPrice());
        m.put("notes", s.getNotes());
        m.put("suspendedFrom", s.getSuspendedFrom());
        m.put("suspendedTo", s.getSuspendedTo());
        m.put("stopAndGoApplied", s.isStopAndGoApplied());
        m.put("totalEntries", s.getTotalEntries());
        m.put("remainingEntries", s.getRemainingEntries());
        m.put("createdAt", s.getCreatedAt());
        return m;
    }

    private Map<String, Object> mapPayment(Payment p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId());
        m.put("subscriptionId", p.getSubscription() != null ? p.getSubscription().getId() : null);
        m.put("amount", p.getAmount());
        m.put("grossAmount", p.getGrossAmount());
        m.put("discountAmount", p.getDiscountAmount());
        m.put("method", p.getMethod() != null ? p.getMethod().name() : null);
        m.put("type", p.getType() != null ? p.getType().name() : null);
        m.put("paymentDate", p.getPaymentDate());
        m.put("notes", p.getNotes());
        m.put("createdAt", p.getCreatedAt());
        return m;
    }

    private Map<String, Object> mapReceipt(Receipt r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("subscriptionId", r.getSubscription() != null ? r.getSubscription().getId() : null);
        m.put("paymentId", r.getPayment() != null ? r.getPayment().getId() : null);
        m.put("receiptNumber", r.getReceiptNumber());
        m.put("receiptYear", r.getReceiptYear());
        m.put("receiptFormattedNumber", r.getReceiptFormattedNumber());
        m.put("issueDate", r.getIssueDate());
        m.put("causale", r.getCausale());
        m.put("amount", r.getAmount());
        m.put("paymentMethod", r.getPaymentMethod() != null ? r.getPaymentMethod().name() : null);
        m.put("status", r.getStatus());
        m.put("stampDutyApplied", r.isStampDutyApplied());
        m.put("stampDutyAmount", r.getStampDutyAmount());
        m.put("notes", r.getNotes());
        m.put("createdAt", r.getCreatedAt());
        return m;
    }

    private Map<String, Object> mapCertificate(MedicalCertificate mc) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", mc.getId());
        m.put("issuedDate", mc.getIssuedDate());
        m.put("expiryDate", mc.getExpiryDate());
        m.put("filePath", mc.getFilePath());
        m.put("notes", mc.getNotes());
        m.put("createdAt", mc.getCreatedAt());
        return m;
    }

    private Map<String, Object> mapAccess(Access a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("nfcTagUid", a.getNfcTagUid());
        m.put("deviceId", a.getDeviceId());
        m.put("accessTime", a.getAccessTime());
        m.put("granted", a.isGranted());
        m.put("denialReason", a.getDenialReason() != null ? a.getDenialReason().name() : null);
        return m;
    }

    private Map<String, Object> mapReservation(Reservation r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("reservationDate", r.getReservationDate());
        m.put("timeSlot", r.getTimeSlot());
        m.put("notes", r.getNotes());
        m.put("createdAt", r.getCreatedAt());
        return m;
    }

    private Map<String, Object> mapNfcTag(NfcTag t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", t.getId());
        m.put("tagUid", t.getTagUid());
        m.put("assignedAt", t.getAssignedAt());
        m.put("active", t.isActive());
        return m;
    }
}
