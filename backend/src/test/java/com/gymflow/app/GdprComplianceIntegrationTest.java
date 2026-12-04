package com.gymflow.app;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gymflow.app.core.auth.JwtService;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.RoleRepository;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.platform.entity.PlatformAdmin;
import com.gymflow.app.platform.repository.PlatformAdminRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayInputStream;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestContainer.class)
@ActiveProfiles("test")
@Transactional
class GdprComplianceIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private GymRepository gymRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private StaffUserRepository staffUserRepository;
    @Autowired private PlatformAdminRepository platformAdminRepository;
    @Autowired private JwtService jwtService;
    @Autowired private PasswordEncoder passwordEncoder;

    private Gym gym;
    private String gymToken;
    private String platformToken;

    @BeforeEach
    void setUp() {
        gym = gymRepository.save(Gym.builder()
            .name("GDPR Gym").slug("gdpr-gym-" + UUID.randomUUID().toString().substring(0, 6))
            .active(true).status("ONBOARDING").settings(Map.of()).build());
        Role adminRole = roleRepository.findByName("ADMIN").orElseThrow();
        StaffUser staff = staffUserRepository.save(StaffUser.builder()
            .gym(gym).email("gdpr-" + UUID.randomUUID() + "@gymflow.it")
            .passwordHash(passwordEncoder.encode("Secret123!"))
            .firstName("Mario").lastName("Rossi").role(adminRole).active(true).build());
        gymToken = jwtService.generateToken(new StaffUserDetails(staff));

        PlatformAdmin pa = platformAdminRepository.save(PlatformAdmin.builder()
            .email("pa-gdpr-" + UUID.randomUUID() + "@gymflow.it")
            .passwordHash(passwordEncoder.encode("Secret123!"))
            .fullName("Platform Owner").role("SUPERADMIN").active(true).build());
        platformToken = jwtService.generatePlatformToken(pa.getId(), pa.getEmail(), pa.getRole());
    }

    @Test
    void onboardingRequiresTermsAcceptance_andPinIsHashedAndMasked() throws Exception {
        // 1. termsAccepted=false -> 422
        mockMvc.perform(post("/api/gym/onboarding/complete")
                .with(csrf())
                .header("Authorization", "Bearer " + gymToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("termsAccepted", false))))
            .andExpect(status().isUnprocessableEntity());

        // 2. termsAccepted=true -> 200 and recorded
        mockMvc.perform(post("/api/gym/onboarding/complete")
                .with(csrf())
                .header("Authorization", "Bearer " + gymToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("termsAccepted", true, "dpaVersion", "2026.1"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.onboardingCompleted").value(true))
            .andExpect(jsonPath("$.dpaVersion").value("2026.1"));

        // 3. Save pinCode -> hashed in DB, masked in GET, verified by verify-pin
        mockMvc.perform(post("/api/gym/settings")
                .with(csrf())
                .header("Authorization", "Bearer " + gymToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("pinEnabled", true, "pinCode", "4321"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pinCode").value(""))
            .andExpect(jsonPath("$.hasPin").value(true));

        Gym reloaded = gymRepository.findById(gym.getId()).orElseThrow();
        String storedPin = (String) reloaded.getSettings().get("pinCode");
        assertTrue(storedPin.startsWith("$2"), "pinCode must be BCrypt-hashed in DB");
        assertNotNull(reloaded.getSettings().get("termsAcceptedAt"));

        mockMvc.perform(post("/api/gym/settings/verify-pin")
                .with(csrf())
                .header("Authorization", "Bearer " + gymToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("pin", "4321"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.valid").value(true));

        // 4. Gym audit CSV export
        mockMvc.perform(get("/api/activity/export")
                .header("Authorization", "Bearer " + gymToken))
            .andExpect(status().isOk())
            .andExpect(header().string("Content-Type", org.hamcrest.Matchers.containsString("text/csv")));
    }

    @Test
    void platformCanExportTenantZipAndPurgeWithSlugConfirmation() throws Exception {
        // 1. Export tenant ZIP
        MvcResult zipRes = mockMvc.perform(get("/api/platform/tenants/" + gym.getId() + "/export")
                .header("Authorization", "Bearer " + platformToken))
            .andExpect(status().isOk())
            .andReturn();

        Set<String> entryNames = new HashSet<>();
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(zipRes.getResponse().getContentAsByteArray()))) {
            ZipEntry e;
            while ((e = zis.getNextEntry()) != null) {
                entryNames.add(e.getName());
            }
        }
        assertTrue(entryNames.contains("gym-info.csv"));
        assertTrue(entryNames.contains("users.csv"));
        assertTrue(entryNames.contains("audit-logs.csv"));

        // 2. Wrong confirmSlug -> 422
        mockMvc.perform(delete("/api/platform/tenants/" + gym.getId() + "/purge")
                .with(csrf())
                .header("Authorization", "Bearer " + platformToken)
                .param("confirmSlug", "wrong-slug"))
            .andExpect(status().isUnprocessableEntity());

        // 3. Exact confirmSlug -> 204 and gym removed
        mockMvc.perform(delete("/api/platform/tenants/" + gym.getId() + "/purge")
                .with(csrf())
                .header("Authorization", "Bearer " + platformToken)
                .param("confirmSlug", gym.getSlug()))
            .andExpect(status().isNoContent());

        assertTrue(gymRepository.findById(gym.getId()).isEmpty());
    }
}
