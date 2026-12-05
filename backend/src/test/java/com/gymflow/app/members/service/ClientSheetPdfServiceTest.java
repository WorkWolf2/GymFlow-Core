package com.gymflow.app.members.service;

import com.gymflow.app.access.repository.NfcTagRepository;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.gym.GymSettingsService;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.MedicalCertificateRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import com.lowagie.text.pdf.PdfReader;
import com.lowagie.text.pdf.parser.PdfTextExtractor;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ClientSheetPdfServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private GymRepository gymRepository;
    @Mock private GymSettingsService gymSettingsService;
    @Mock private SubscriptionRepository subscriptionRepository;
    @Mock private PaymentRepository paymentRepository;
    @Mock private MedicalCertificateRepository medicalCertificateRepository;
    @Mock private NfcTagRepository nfcTagRepository;

    @InjectMocks
    private ClientSheetPdfService clientSheetPdfService;

    private UUID gymId;
    private Gym gym;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        gym = Gym.builder()
            .id(gymId)
            .name("Seed Gym")
            .address("Via Vecchia 1")
            .phone("02123456")
            .email("info@seed.it")
            .build();

        Role role = Role.builder().id(1L).name("ADMIN").permissions(Set.of()).build();
        StaffUser staff = StaffUser.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .role(role)
            .email("admin@gym.local")
            .passwordHash("hash")
            .build();
        StaffUserDetails details = new StaffUserDetails(staff);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(details, null, details.getAuthorities())
        );
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void generatePdf_usesGymSettingsInHeaderAndFooter() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
            .id(userId)
            .gym(gym)
            .clientCode(77L)
            .firstName("Luca")
            .lastName("Verdi")
            .build();

        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(userId, gymId)).thenReturn(Optional.of(user));
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(gymSettingsService.getSettings(gymId)).thenReturn(Map.of(
            "asdName", "ASD Olympia",
            "asdLegalAddress", "Via Garibaldi 10, Bologna",
            "asdFiscalCode", "80011223344",
            "asdVatNumber", "09988776655"
        ));
        when(subscriptionRepository.findByUserIdAndDeletedAtIsNullOrderByStartDateDesc(userId)).thenReturn(List.of());
        when(paymentRepository.findByUserIdAndDeletedAtIsNullOrderByPaymentDateDesc(userId)).thenReturn(List.of());
        when(medicalCertificateRepository.findFirstByUser_IdAndDeletedAtIsNullOrderByExpiryDateDesc(userId))
            .thenReturn(Optional.empty());
        when(nfcTagRepository.findByUserIdAndActiveTrue(userId)).thenReturn(Optional.empty());

        MockHttpServletResponse response = new MockHttpServletResponse();
        clientSheetPdfService.generatePdf(userId, response);

        try (PdfReader reader = new PdfReader(response.getContentAsByteArray())) {
            String text = new PdfTextExtractor(reader).getTextFromPage(1);
            assertTrue(text.contains("ASD OLYMPIA"));
            assertTrue(text.contains("Via Garibaldi 10, Bologna"));
            assertTrue(text.contains("80011223344"));
            assertTrue(text.contains("ASD Olympia — Scheda cliente"));
            assertFalse(text.contains("SEED GYM"));
            assertFalse(text.contains("null"));
        }
    }
}
