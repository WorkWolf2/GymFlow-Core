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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.function.Consumer;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GdprAnonymizationServiceTest {

    @Mock private GymRepository gymRepository;
    @Mock private UserRepository userRepository;
    @Mock private MedicalCertificateRepository medicalCertificateRepository;
    @Mock private NfcTagRepository nfcTagRepository;
    @Mock private ReservationRepository reservationRepository;
    @Mock private FileStorageService fileStorageService;
    @Mock private AuditService auditService;
    @Mock private TransactionTemplate transactionTemplate;

    @InjectMocks
    private GdprAnonymizationService gdprAnonymizationService;

    private UUID gymId;
    private UUID userId;
    private Gym gym;
    private User user;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(gdprAnonymizationService, "enabled", true);
        ReflectionTestUtils.setField(gdprAnonymizationService, "defaultRetentionDays", 365);
        lenient().doAnswer(inv -> {
            Consumer<TransactionStatus> callback = inv.getArgument(0);
            callback.accept(null);
            return null;
        }).when(transactionTemplate).executeWithoutResult(any());

        gymId = UUID.randomUUID();
        userId = UUID.fromString("12345678-aaaa-bbbb-cccc-1234567890ab");
        gym = Gym.builder()
            .id(gymId)
            .name("GymFlow Test")
            .settings(Map.of("gdprRetentionDays", 90))
            .build();

        user = User.builder()
            .id(userId)
            .clientCode(42L)
            .gym(gym)
            .firstName("Laura")
            .lastName("Bianchi")
            .email("laura.bianchi@example.com")
            .phone("+393339876543")
            .birthDate(LocalDate.of(1995, 7, 12))
            .birthPlace("Milano")
            .birthProvince("MI")
            .sex("F")
            .fiscalCode("BNCLRA95L52F205Z")
            .address("Via Torino 10")
            .parentName("Marco Bianchi")
            .parentFiscalCode("BNCMRC65A01F205X")
            .notes("VIP member")
            .avatarPath("avatars/laura.png")
            .docFrontPath("docs/front.jpg")
            .docBackPath("docs/back.jpg")
            .signaturePath("signatures/laura.png")
            .active(true)
            .deletedAt(LocalDateTime.now().minusDays(100))
            .build();
    }

    @Test
    void anonymizeUser_overwritesPiiDeletesFilesAndScrubsRelatedData() {
        MedicalCertificate cert = MedicalCertificate.builder()
            .id(UUID.randomUUID())
            .user(user)
            .issuedDate(LocalDate.of(2025, 1, 1))
            .expiryDate(LocalDate.of(2026, 1, 1))
            .filePath("certs/laura-cert.pdf")
            .notes("Certificato agonistico")
            .build();
        NfcTag tag = NfcTag.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .user(user)
            .tagUid("AABBCCDD")
            .active(true)
            .build();
        Reservation reservation = Reservation.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .user(user)
            .guestName("Laura Bianchi")
            .guestPhone("+393339876543")
            .guestEmail("laura.bianchi@example.com")
            .reservationDate(LocalDate.of(2025, 6, 1))
            .timeSlot("10:00")
            .notes("Sala pesi")
            .build();

        when(medicalCertificateRepository.findByUserIdAndUserGymId(userId, gymId)).thenReturn(List.of(cert));
        when(nfcTagRepository.findAllByUserIdAndGymId(userId, gymId)).thenReturn(List.of(tag));
        when(reservationRepository.findByUserIdAndGymIdOrderByReservationDateDescTimeSlotDesc(userId, gymId))
            .thenReturn(List.of(reservation));

        gdprAnonymizationService.anonymizeUser(user);

        String shortId = "12345678";
        String expectedMarker = "DELETED_" + shortId;

        assertEquals("DELETED", user.getFirstName());
        assertEquals(expectedMarker, user.getLastName());
        assertEquals(expectedMarker, user.getEmail());
        assertEquals(expectedMarker, user.getFiscalCode());
        assertTrue(user.getFiscalCode().length() <= 20);
        assertNull(user.getPhone());
        assertNull(user.getBirthDate());
        assertNull(user.getBirthPlace());
        assertNull(user.getBirthProvince());
        assertNull(user.getSex());
        assertNull(user.getAddress());
        assertNull(user.getParentName());
        assertNull(user.getParentFiscalCode());
        assertNull(user.getNotes());
        assertNull(user.getAvatarPath());
        assertNull(user.getDocFrontPath());
        assertNull(user.getDocBackPath());
        assertNull(user.getSignaturePath());
        assertFalse(user.isActive());
        assertNotNull(user.getAnonymizedAt());

        verify(fileStorageService).delete("avatars/laura.png");
        verify(fileStorageService).delete("docs/front.jpg");
        verify(fileStorageService).delete("docs/back.jpg");
        verify(fileStorageService).delete("signatures/laura.png");
        verify(fileStorageService).delete("certs/laura-cert.pdf");

        assertNull(cert.getFilePath());
        assertNull(cert.getNotes());
        assertNotNull(cert.getDeletedAt());
        verify(medicalCertificateRepository).saveAll(List.of(cert));

        assertNull(tag.getUser());
        assertFalse(tag.isActive());
        verify(nfcTagRepository).saveAll(List.of(tag));

        assertNull(reservation.getGuestName());
        assertNull(reservation.getGuestPhone());
        assertNull(reservation.getGuestEmail());
        assertNull(reservation.getNotes());
        verify(reservationRepository).saveAll(List.of(reservation));

        verify(userRepository).save(user);
        verify(auditService).logSystem(gymId, "USER_ANONYMIZED", "User", userId.toString());
    }

    @Test
    void anonymizeExpiredDeletedUsers_respectsPerGymRetentionDaysAndMinClamp() {
        Gym gymCustom = Gym.builder()
            .id(UUID.randomUUID())
            .name("Custom Retention Gym")
            .settings(Map.of("gdprRetentionDays", 60))
            .build();
        Gym gymBelowMin = Gym.builder()
            .id(UUID.randomUUID())
            .name("Min Clamp Gym")
            .settings(Map.of("gdprRetentionDays", 5))
            .build();
        Gym gymDefault = Gym.builder()
            .id(UUID.randomUUID())
            .name("Default Retention Gym")
            .settings(Map.of())
            .build();

        when(gymRepository.findAll()).thenReturn(List.of(gymCustom, gymBelowMin, gymDefault));
        when(userRepository.findByGymIdAndDeletedAtBeforeAndAnonymizedAtIsNull(any(), any()))
            .thenReturn(List.of());

        LocalDateTime beforeRun = LocalDateTime.now();
        gdprAnonymizationService.anonymizeExpiredDeletedUsers();

        ArgumentCaptor<LocalDateTime> customCutoff = ArgumentCaptor.forClass(LocalDateTime.class);
        verify(userRepository).findByGymIdAndDeletedAtBeforeAndAnonymizedAtIsNull(
            eq(gymCustom.getId()), customCutoff.capture());
        long customDays = Duration.between(customCutoff.getValue(), beforeRun).toDays();
        assertTrue(customDays >= 59 && customDays <= 61, "Expected ~60 days, got " + customDays);

        ArgumentCaptor<LocalDateTime> minCutoff = ArgumentCaptor.forClass(LocalDateTime.class);
        verify(userRepository).findByGymIdAndDeletedAtBeforeAndAnonymizedAtIsNull(
            eq(gymBelowMin.getId()), minCutoff.capture());
        long minDays = Duration.between(minCutoff.getValue(), beforeRun).toDays();
        assertTrue(minDays >= 29 && minDays <= 31, "Expected clamped 30 days, got " + minDays);

        ArgumentCaptor<LocalDateTime> defaultCutoff = ArgumentCaptor.forClass(LocalDateTime.class);
        verify(userRepository).findByGymIdAndDeletedAtBeforeAndAnonymizedAtIsNull(
            eq(gymDefault.getId()), defaultCutoff.capture());
        long defaultDays = Duration.between(defaultCutoff.getValue(), beforeRun).toDays();
        assertTrue(defaultDays >= 364 && defaultDays <= 366, "Expected ~365 days, got " + defaultDays);
    }

    @Test
    void anonymizeExpiredDeletedUsers_whenDisabled_doesNothing() {
        ReflectionTestUtils.setField(gdprAnonymizationService, "enabled", false);

        gdprAnonymizationService.anonymizeExpiredDeletedUsers();

        verifyNoInteractions(gymRepository, userRepository, auditService);
    }
}
