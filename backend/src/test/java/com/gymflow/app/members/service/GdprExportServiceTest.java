package com.gymflow.app.members.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.gymflow.app.access.entity.Access;
import com.gymflow.app.access.entity.NfcTag;
import com.gymflow.app.access.repository.AccessRepository;
import com.gymflow.app.access.repository.NfcTagRepository;
import com.gymflow.app.bookings.entity.Reservation;
import com.gymflow.app.bookings.repository.ReservationRepository;
import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.files.service.FileStorageService;
import com.gymflow.app.members.entity.MedicalCertificate;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.MedicalCertificateRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.payments.entity.Payment;
import com.gymflow.app.payments.entity.PaymentMethod;
import com.gymflow.app.payments.entity.PaymentType;
import com.gymflow.app.payments.entity.Receipt;
import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.payments.repository.ReceiptRepository;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.subscriptions.entity.SubscriptionType;
import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GdprExportServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private SubscriptionRepository subscriptionRepository;
    @Mock private PaymentRepository paymentRepository;
    @Mock private ReceiptRepository receiptRepository;
    @Mock private MedicalCertificateRepository medicalCertificateRepository;
    @Mock private AccessRepository accessRepository;
    @Mock private ReservationRepository reservationRepository;
    @Mock private NfcTagRepository nfcTagRepository;
    @Mock private FileStorageService fileStorageService;
    @Mock private AuditService auditService;

    private ObjectMapper objectMapper;
    private GdprExportService gdprExportService;

    private UUID gymId;
    private UUID userId;
    private Gym gym;
    private User user;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);

        gdprExportService = new GdprExportService(
            userRepository,
            subscriptionRepository,
            paymentRepository,
            receiptRepository,
            medicalCertificateRepository,
            accessRepository,
            reservationRepository,
            nfcTagRepository,
            fileStorageService,
            auditService,
            objectMapper
        );

        gymId = UUID.randomUUID();
        userId = UUID.randomUUID();
        gym = Gym.builder().id(gymId).name("GymFlow Test").build();
        user = User.builder()
            .id(userId)
            .clientCode(101L)
            .gym(gym)
            .firstName("Mario")
            .lastName("Rossi")
            .email("mario.rossi@example.com")
            .phone("+393331234567")
            .birthDate(LocalDate.of(1990, 4, 15))
            .fiscalCode("RSSMRA90D15H501X")
            .address("Via Roma 1")
            .avatarPath("avatars/avatar.png")
            .docFrontPath("local:docs/front.jpg")
            .signaturePath("signatures/sig.png")
            .active(true)
            .build();
    }

    @Test
    void exportUserDataZip_success_containsMemberDataJsonAndFiles() throws Exception {
        UUID certId = UUID.randomUUID();
        UUID receiptId = UUID.randomUUID();

        SubscriptionType subType = SubscriptionType.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .name("Mensile Open")
            .type(SubscriptionTypeEnum.ABBONAMENTO)
            .basePrice(new BigDecimal("50.00"))
            .build();
        Subscription subscription = Subscription.builder()
            .id(UUID.randomUUID())
            .user(user)
            .subscriptionType(subType)
            .startDate(LocalDate.of(2026, 1, 1))
            .endDate(LocalDate.of(2026, 1, 31))
            .price(new BigDecimal("50.00"))
            .build();
        Payment payment = Payment.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .user(user)
            .subscription(subscription)
            .amount(new BigDecimal("50.00"))
            .method(PaymentMethod.CARD)
            .type(PaymentType.INCOME)
            .paymentDate(LocalDate.of(2026, 1, 1))
            .build();
        Receipt receipt = Receipt.builder()
            .id(receiptId)
            .gym(gym)
            .user(user)
            .subscription(subscription)
            .payment(payment)
            .receiptNumber(1)
            .receiptYear(2026)
            .receiptFormattedNumber("1/2026")
            .issueDate(LocalDate.of(2026, 1, 1))
            .causale("Quota mensile")
            .amount(new BigDecimal("50.00"))
            .paymentMethod(PaymentMethod.CARD)
            .pdfStoragePath("receipts/rec-1.pdf")
            .build();
        MedicalCertificate cert = MedicalCertificate.builder()
            .id(certId)
            .user(user)
            .issuedDate(LocalDate.of(2026, 1, 1))
            .expiryDate(LocalDate.of(2027, 1, 1))
            .filePath("certs/cert.pdf")
            .notes("Idoneo")
            .build();
        Access access = Access.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .user(user)
            .nfcTagUid("TAG123")
            .accessTime(LocalDateTime.of(2026, 1, 2, 10, 0))
            .granted(true)
            .build();
        Reservation reservation = Reservation.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .user(user)
            .reservationDate(LocalDate.of(2026, 1, 3))
            .timeSlot("18:00")
            .build();
        NfcTag nfcTag = NfcTag.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .user(user)
            .tagUid("TAG123")
            .active(true)
            .build();

        when(userRepository.findByIdAndGymId(userId, gymId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserIdAndUserGymIdAndDeletedAtIsNullOrderByStartDateDesc(userId, gymId))
            .thenReturn(List.of(subscription));
        when(paymentRepository.findByUserIdAndGymIdAndDeletedAtIsNullOrderByPaymentDateDesc(userId, gymId))
            .thenReturn(List.of(payment));
        when(receiptRepository.findByUserIdAndGymIdAndDeletedAtIsNullOrderByIssueDateDescReceiptNumberDesc(userId, gymId))
            .thenReturn(List.of(receipt));
        when(medicalCertificateRepository.findActiveByUserAndGymId(userId, gymId))
            .thenReturn(List.of(cert));
        when(accessRepository.findByUserIdAndGymIdOrderByAccessTimeDesc(userId, gymId))
            .thenReturn(List.of(access));
        when(reservationRepository.findByUserIdAndGymIdOrderByReservationDateDescTimeSlotDesc(userId, gymId))
            .thenReturn(List.of(reservation));
        when(nfcTagRepository.findAllByUserIdAndGymId(userId, gymId))
            .thenReturn(List.of(nfcTag));

        when(fileStorageService.get("avatars/avatar.png"))
            .thenReturn(new ByteArrayInputStream("avatar-bytes".getBytes(StandardCharsets.UTF_8)));
        when(fileStorageService.get("local:docs/front.jpg"))
            .thenReturn(new ByteArrayInputStream("doc-bytes".getBytes(StandardCharsets.UTF_8)));
        when(fileStorageService.get("signatures/sig.png"))
            .thenReturn(new ByteArrayInputStream("sig-bytes".getBytes(StandardCharsets.UTF_8)));
        when(fileStorageService.get("certs/cert.pdf"))
            .thenReturn(new ByteArrayInputStream("cert-bytes".getBytes(StandardCharsets.UTF_8)));
        when(fileStorageService.get("receipts/rec-1.pdf"))
            .thenReturn(new ByteArrayInputStream("receipt-bytes".getBytes(StandardCharsets.UTF_8)));

        GdprExportService.ExportResult result = gdprExportService.exportUserDataZip(userId, gymId);

        assertEquals("member-export-101.zip", result.filename());
        assertNotNull(result.zipBytes());

        Map<String, byte[]> entries = unzip(result.zipBytes());
        assertTrue(entries.containsKey("member-data.json"));
        assertTrue(entries.containsKey("files/avatar_avatar.png"));
        assertTrue(entries.containsKey("files/doc-front_front.jpg"));
        assertTrue(entries.containsKey("files/signature_sig.png"));
        assertTrue(entries.containsKey("files/medical-cert-" + certId + "_cert.pdf"));
        assertTrue(entries.containsKey("files/receipt-" + receiptId + "_rec-1.pdf"));

        JsonNode root = objectMapper.readTree(entries.get("member-data.json"));
        assertNotNull(root.get("exportedAt").asText());
        assertEquals("Mario", root.get("profile").get("firstName").asText());
        assertEquals(1, root.get("subscriptions").size());
        assertEquals(1, root.get("payments").size());
        assertEquals(1, root.get("receipts").size());
        assertEquals(1, root.get("medicalCertificates").size());
        assertEquals(1, root.get("accessLogs").size());
        assertEquals(1, root.get("reservations").size());
        assertEquals(1, root.get("nfcTags").size());

        verify(auditService).log("USER_DATA_EXPORTED", "User", userId.toString());
    }

    @Test
    void exportUserDataZip_missingFileResilience_stillSucceeds() throws Exception {
        when(userRepository.findByIdAndGymId(userId, gymId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserIdAndUserGymIdAndDeletedAtIsNullOrderByStartDateDesc(userId, gymId))
            .thenReturn(List.of());
        when(paymentRepository.findByUserIdAndGymIdAndDeletedAtIsNullOrderByPaymentDateDesc(userId, gymId))
            .thenReturn(List.of());
        when(receiptRepository.findByUserIdAndGymIdAndDeletedAtIsNullOrderByIssueDateDescReceiptNumberDesc(userId, gymId))
            .thenReturn(List.of());
        when(medicalCertificateRepository.findActiveByUserAndGymId(userId, gymId))
            .thenReturn(List.of());
        when(accessRepository.findByUserIdAndGymIdOrderByAccessTimeDesc(userId, gymId))
            .thenReturn(List.of());
        when(reservationRepository.findByUserIdAndGymIdOrderByReservationDateDescTimeSlotDesc(userId, gymId))
            .thenReturn(List.of());
        when(nfcTagRepository.findAllByUserIdAndGymId(userId, gymId))
            .thenReturn(List.of());

        when(fileStorageService.get("avatars/avatar.png")).thenThrow(new RuntimeException("File not found on MinIO"));
        when(fileStorageService.get("local:docs/front.jpg"))
            .thenReturn(new ByteArrayInputStream("doc-bytes".getBytes(StandardCharsets.UTF_8)));
        when(fileStorageService.get("signatures/sig.png")).thenReturn(null);

        GdprExportService.ExportResult result = gdprExportService.exportUserDataZip(userId, gymId);

        Map<String, byte[]> entries = unzip(result.zipBytes());
        assertTrue(entries.containsKey("member-data.json"));
        assertFalse(entries.containsKey("files/avatar_avatar.png"));
        assertTrue(entries.containsKey("files/doc-front_front.jpg"));
        assertFalse(entries.containsKey("files/signature_sig.png"));
    }

    @Test
    void exportUserDataZip_wrongTenant_throwsResourceNotFound() {
        UUID otherGymId = UUID.randomUUID();
        when(userRepository.findByIdAndGymId(userId, otherGymId)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class,
            () -> gdprExportService.exportUserDataZip(userId, otherGymId));
        verifyNoInteractions(auditService);
    }

    @Test
    void exportUserDataZip_alreadyAnonymized_throwsBusinessException() {
        user.setAnonymizedAt(LocalDateTime.now().minusDays(1));
        when(userRepository.findByIdAndGymId(userId, gymId)).thenReturn(Optional.of(user));

        assertThrows(BusinessException.class,
            () -> gdprExportService.exportUserDataZip(userId, gymId));
        verifyNoInteractions(auditService);
    }

    @Test
    void prepareExportAndWriteZip_streamsDirectlyToOutputStream() throws Exception {
        when(userRepository.findByIdAndGymId(userId, gymId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserIdAndUserGymIdAndDeletedAtIsNullOrderByStartDateDesc(userId, gymId))
            .thenReturn(List.of());
        when(paymentRepository.findByUserIdAndGymIdAndDeletedAtIsNullOrderByPaymentDateDesc(userId, gymId))
            .thenReturn(List.of());
        when(receiptRepository.findByUserIdAndGymIdAndDeletedAtIsNullOrderByIssueDateDescReceiptNumberDesc(userId, gymId))
            .thenReturn(List.of());
        when(medicalCertificateRepository.findActiveByUserAndGymId(userId, gymId))
            .thenReturn(List.of());
        when(accessRepository.findByUserIdAndGymIdOrderByAccessTimeDesc(userId, gymId))
            .thenReturn(List.of());
        when(reservationRepository.findByUserIdAndGymIdOrderByReservationDateDescTimeSlotDesc(userId, gymId))
            .thenReturn(List.of());
        when(nfcTagRepository.findAllByUserIdAndGymId(userId, gymId))
            .thenReturn(List.of());
        when(fileStorageService.get("avatars/avatar.png"))
            .thenReturn(new ByteArrayInputStream("avatar-bytes".getBytes(StandardCharsets.UTF_8)));
        when(fileStorageService.get("local:docs/front.jpg")).thenReturn(null);
        when(fileStorageService.get("signatures/sig.png")).thenReturn(null);

        GdprExportService.PreparedExport plan = gdprExportService.prepareExport(userId, gymId);
        assertEquals("member-export-101.zip", plan.filename());
        verify(auditService).log("USER_DATA_EXPORTED", "User", userId.toString());

        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        gdprExportService.writeZip(plan, out);

        Map<String, byte[]> entries = unzip(out.toByteArray());
        assertTrue(entries.containsKey("member-data.json"));
        assertTrue(entries.containsKey("files/avatar_avatar.png"));
    }

    private Map<String, byte[]> unzip(byte[] zipBytes) throws Exception {
        Map<String, byte[]> entries = new HashMap<>();
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(zipBytes))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                entries.put(entry.getName(), zis.readAllBytes());
                zis.closeEntry();
            }
        }
        return entries;
    }
}
