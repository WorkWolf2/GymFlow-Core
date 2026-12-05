package com.gymflow.app.reports.service;

import com.gymflow.app.access.repository.AccessRepository;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.gym.GymSettingsService;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.MedicalCertificateRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.payments.entity.Payment;
import com.gymflow.app.payments.entity.PaymentMethod;
import com.gymflow.app.payments.entity.PaymentType;
import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.payments.repository.VoucherRepository;
import com.gymflow.app.reports.entity.ReportType;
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

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReportServiceTest {

    @Mock private GymRepository gymRepository;
    @Mock private GymSettingsService gymSettingsService;
    @Mock private SubscriptionRepository subscriptionRepository;
    @Mock private MedicalCertificateRepository certificateRepository;
    @Mock private UserRepository userRepository;
    @Mock private AccessRepository accessRepository;
    @Mock private VoucherRepository voucherRepository;
    @Mock private PaymentRepository paymentRepository;

    @InjectMocks
    private ReportService reportService;

    @InjectMocks
    private PaymentReportService paymentReportService;

    private UUID gymId;
    private Gym gym;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        gym = Gym.builder()
            .id(gymId)
            .name("Default Seed Gym")
            .address("Via Vecchia 1")
            .phone("02123456")
            .email("info@seedgym.it")
            .settings(Map.of(
                "asdName", "ASD Iron Club",
                "asdLegalAddress", "Via Roma 99, Milano",
                "asdFiscalCode", "90011223344",
                "asdVatNumber", "11223344556",
                "asdRasdNumber", "RASD-7788",
                "asdAffiliation", "CONI / CSEN"
            ))
            .build();

        Role role = Role.builder().id(1L).name("ADMIN").permissions(Set.of()).build();
        StaffUser staff = StaffUser.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .role(role)
            .email("admin@gymflow.local")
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
    void gymHeaderInfo_usesSettingsWithFallbackToGymColumns() {
        ReportExportHelper.GymHeaderInfo info = ReportExportHelper.GymHeaderInfo.from(gym);
        assertEquals("ASD Iron Club", info.name());
        assertEquals("Via Roma 99, Milano", info.address());
        assertEquals("90011223344", info.fiscalCode());
        assertEquals("11223344556", info.vatNumber());
        assertEquals("RASD-7788", info.rasdNumber());
        assertEquals("CONI / CSEN", info.affiliation());

        Gym fallbackGym = Gym.builder().name("Fallback Gym").address("Via Nuova 2").build();
        ReportExportHelper.GymHeaderInfo fallback = ReportExportHelper.GymHeaderInfo.from(fallbackGym);
        assertEquals("Fallback Gym", fallback.name());
        assertEquals("Via Nuova 2", fallback.address());
        assertEquals("", fallback.fiscalCode());
    }

    @Test
    void generatePdf_usesGymSettingsInHeaderAndFooter() throws Exception {
        User client = User.builder().clientCode(101L).firstName("Mario").lastName("Rossi").active(true).build();
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(gymSettingsService.getSettings(gymId)).thenReturn(gym.getSettings());
        when(userRepository.findByGymIdAndDeletedAtIsNullOrderByLastNameAscFirstNameAsc(gymId))
            .thenReturn(List.of(client));

        MockHttpServletResponse response = new MockHttpServletResponse();
        reportService.generate(ReportType.CLIENTS, null, null, response);

        assertEquals("application/pdf", response.getContentType());
        assertTrue(response.getHeader("Content-Disposition").endsWith(".pdf\""));

        try (PdfReader reader = new PdfReader(response.getContentAsByteArray())) {
            String text = new PdfTextExtractor(reader).getTextFromPage(1);
            assertTrue(text.contains("ASD IRON CLUB"), "PDF should contain settings asdName");
            assertTrue(text.contains("Via Roma 99, Milano"), "PDF should contain settings asdLegalAddress");
            assertTrue(text.contains("90011223344"), "PDF should contain settings asdFiscalCode");
            assertTrue(text.contains("ASD Iron Club"), "PDF footer should contain settings asdName");
            assertFalse(text.contains("DEFAULT SEED GYM"), "PDF should not use stale seed gym name");
        }
    }

    @Test
    void generateCsv_writesUtf8BomAndEscapedRows() throws Exception {
        User client = User.builder()
            .clientCode(42L)
            .firstName("Giulia, Anna")
            .lastName("Bianchi")
            .phone("=333123456")
            .email("giulia@example.com")
            .active(true)
            .build();
        when(userRepository.findByGymIdAndDeletedAtIsNullOrderByLastNameAscFirstNameAsc(gymId))
            .thenReturn(List.of(client));

        MockHttpServletResponse response = new MockHttpServletResponse();
        reportService.generateCsv(ReportType.CLIENTS, null, null, response);

        assertTrue(response.getContentType().startsWith("text/csv"));
        assertTrue(response.getHeader("Content-Disposition").endsWith(".csv\""));

        String csv = new String(response.getContentAsByteArray(), StandardCharsets.UTF_8);
        assertTrue(csv.startsWith("\uFEFFCodice,Cliente,Telefono,Email,Nascita,Stato"));
        assertTrue(csv.contains("\"Giulia, Anna Bianchi\""), "Comma in name should be quoted");
        assertTrue(csv.contains("'=333123456"), "Formula-like prefix should be neutralized");
    }

    @Test
    void paymentReports_pdfUsesSettingsAndCsvExportsSignedAmounts() throws Exception {
        LocalDate from = LocalDate.of(2026, 12, 1);
        LocalDate to = LocalDate.of(2026, 12, 31);
        User client = User.builder().firstName("Luca").lastName("Verdi").build();
        Payment income = Payment.builder()
            .paymentDate(LocalDate.of(2026, 12, 2))
            .type(PaymentType.INCOME)
            .method(PaymentMethod.CARD)
            .amount(new BigDecimal("50.00"))
            .notes("Mensile")
            .user(client)
            .build();
        Payment expense = Payment.builder()
            .paymentDate(LocalDate.of(2026, 12, 3))
            .type(PaymentType.EXPENSE)
            .method(PaymentMethod.CASH)
            .amount(new BigDecimal("15.50"))
            .notes("Pulizia")
            .build();

        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(gymSettingsService.getSettings(gymId)).thenReturn(gym.getSettings());
        when(paymentRepository.findByGymAndDateRange(gymId, from, to)).thenReturn(List.of(income, expense));

        MockHttpServletResponse pdfResponse = new MockHttpServletResponse();
        paymentReportService.generatePdfReport(from, to, null, null, pdfResponse);
        try (PdfReader reader = new PdfReader(pdfResponse.getContentAsByteArray())) {
            String text = new PdfTextExtractor(reader).getTextFromPage(1);
            assertTrue(text.contains("ASD IRON CLUB"));
            assertTrue(text.contains("Via Roma 99, Milano"));
        }

        MockHttpServletResponse csvResponse = new MockHttpServletResponse();
        paymentReportService.generateCsvReport(from, to, null, null, csvResponse);
        assertTrue(csvResponse.getContentType().startsWith("text/csv"));
        String csv = new String(csvResponse.getContentAsByteArray(), StandardCharsets.UTF_8);
        assertTrue(csv.startsWith("\uFEFFData,Tipo,Cliente,Metodo,Note,Importo"));
        assertTrue(csv.contains("02/12/2026,Incasso,Luca Verdi,Carta,Mensile,\"50,00\""));
        assertTrue(csv.contains("03/12/2026,Uscita,—,Contanti,Pulizia,\"-15,50\""));
    }
}
