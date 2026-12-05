package com.gymflow.app.members.service;

import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.members.entity.MedicalCertificate;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.MedicalCertificateRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.io.ByteArrayInputStream;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ClientDetailedExcelServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private SubscriptionRepository subscriptionRepository;
    @Mock private PaymentRepository paymentRepository;
    @Mock private MedicalCertificateRepository certificateRepository;

    private ClientDetailedExcelService service;
    private UUID gymId;
    private Gym gym;

    @BeforeEach
    void setUp() {
        service = new ClientDetailedExcelService(
            userRepository, subscriptionRepository, paymentRepository, certificateRepository);
        gymId = UUID.randomUUID();
        gym = Gym.builder().id(gymId).name("Test Gym").active(true).status("ACTIVE").build();
        Role role = Role.builder().id(1L).name("ADMIN").permissions(Set.of()).build();
        StaffUser staff = StaffUser.builder()
            .id(UUID.randomUUID()).gym(gym).role(role)
            .email("admin@test.it").passwordHash("hash").active(true).build();
        StaffUserDetails principal = new StaffUserDetails(staff, gym, role, true);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void exportDetailedClientsExcel_streamsValidWorkbookWithSxssf() throws Exception {
        User client = User.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .clientCode(42L)
            .firstName("Mario")
            .lastName("Rossi")
            .email("mario@test.it")
            .phone("+393331234567")
            .birthDate(LocalDate.of(1990, 5, 10))
            .active(true)
            .build();

        MedicalCertificate cert = MedicalCertificate.builder()
            .id(UUID.randomUUID())
            .user(client)
            .expiryDate(LocalDate.now().plusMonths(11))
            .build();

        when(userRepository.findByGymIdAndDeletedAtIsNullOrderByLastNameAscFirstNameAsc(gymId))
            .thenReturn(List.of(client));
        when(subscriptionRepository.findAllByGymWithUserAndType(gymId)).thenReturn(List.of());
        when(paymentRepository.findAllSubscriptionPaymentsByGym(gymId)).thenReturn(List.of());
        when(certificateRepository.findAllByGymOrderByExpiryDateDesc(gymId)).thenReturn(List.of(cert));

        MockHttpServletResponse response = new MockHttpServletResponse();
        service.exportDetailedClientsExcel(response);

        assertEquals("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", response.getContentType());
        assertTrue(response.getHeader("Content-Disposition").contains("report_clienti_dettagliato_"));

        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(response.getContentAsByteArray()))) {
            Sheet sheet = wb.getSheet("Report Clienti");
            assertNotNull(sheet);
            assertTrue(sheet.getRow(0).getCell(0).getStringCellValue().contains("REPORT DETTAGLIATO CLIENTI"));
            assertEquals("Codice Cliente", sheet.getRow(2).getCell(0).getStringCellValue());
            assertEquals("42", sheet.getRow(3).getCell(0).getStringCellValue());
            assertEquals("Rossi", sheet.getRow(3).getCell(1).getStringCellValue());
            assertEquals("Mario", sheet.getRow(3).getCell(2).getStringCellValue());
        }
    }
}
