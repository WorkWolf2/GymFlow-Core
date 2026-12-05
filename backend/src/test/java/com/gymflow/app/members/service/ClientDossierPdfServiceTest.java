package com.gymflow.app.members.service;

import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.gym.GymSettingsService;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.ClientDossierNoteRepository;
import com.gymflow.app.members.repository.ClientDossierProfileRepository;
import com.gymflow.app.members.repository.ClientDossierProgramRepository;
import com.gymflow.app.members.repository.ClientDossierProgressRepository;
import com.gymflow.app.members.repository.UserRepository;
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

import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ClientDossierPdfServiceTest {

    @Mock private UserRepository users;
    @Mock private GymRepository gyms;
    @Mock private GymSettingsService gymSettingsService;
    @Mock private ClientDossierProfileRepository profileRepo;
    @Mock private ClientDossierProgressRepository progressRepo;
    @Mock private ClientDossierProgramRepository programRepo;
    @Mock private ClientDossierNoteRepository notesRepo;

    @InjectMocks
    private ClientDossierPdfService clientDossierPdfService;

    private UUID gymId;
    private Gym gym;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        gym = Gym.builder()
            .id(gymId)
            .name("Seed Gym")
            .address("Via Vecchia 1")
            .phone("051223344")
            .email("segreteria@titanclub.it")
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
    void generate_usesGymSettingsInHeaderAndFooterWithoutHardcodedBrand() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
            .id(userId)
            .gym(gym)
            .clientCode(88L)
            .firstName("Sara")
            .lastName("Conti")
            .build();

        when(users.findByIdAndGymIdAndDeletedAtIsNull(userId, gymId)).thenReturn(Optional.of(user));
        when(gyms.findById(gymId)).thenReturn(Optional.of(gym));
        when(gymSettingsService.getSettings(gymId)).thenReturn(Map.of(
            "asdName", "ASD Titan Club",
            "asdLegalAddress", "Piazza Duomo 5, Firenze",
            "asdFiscalCode", "91022334455"
        ));
        when(profileRepo.findByUserId(userId)).thenReturn(Optional.empty());

        MockHttpServletResponse response = new MockHttpServletResponse();
        clientDossierPdfService.generate(userId, null, null, null, false, false, false, false, response);

        try (PdfReader reader = new PdfReader(response.getContentAsByteArray())) {
            String text = new PdfTextExtractor(reader).getTextFromPage(1);
            assertTrue(text.contains("ASD TITAN CLUB"));
            assertTrue(text.contains("Piazza Duomo 5, Firenze"));
            assertTrue(text.contains("91022334455"));
            assertTrue(text.contains("Documento riservato e confidenziale — ASD Titan Club"));
            assertFalse(text.contains("GymFlow System"), "Must not contain hardcoded GymFlow System footer");
            assertFalse(text.contains("SEED GYM"));
            assertFalse(text.contains("null"));
        }
    }
}
