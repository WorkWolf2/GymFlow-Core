package com.gymflow.app;

import com.fasterxml.jackson.databind.JsonNode;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestContainer.class)
@ActiveProfiles("test")
@Transactional
class PlatformAndOnboardingIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private PlatformAdminRepository platformAdminRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private GymRepository gymRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private StaffUserRepository staffUserRepository;
    @Autowired private JwtService jwtService;

    private String platformEmail;
    private String gymAdminToken;

    @BeforeEach
    void setUp() {
        platformEmail = "owner-" + UUID.randomUUID().toString().substring(0, 6) + "@gymflow.it";
        platformAdminRepository.save(PlatformAdmin.builder()
            .email(platformEmail)
            .passwordHash(passwordEncoder.encode("SuperSecret123!"))
            .fullName("Platform Owner")
            .role("SUPERADMIN")
            .active(true)
            .build());

        Role adminRole = roleRepository.findByName("ADMIN").orElseThrow();
        Gym gym = gymRepository.save(Gym.builder()
            .name("Gym Test").slug("gym-test-" + UUID.randomUUID().toString().substring(0, 6))
            .active(true).status("ACTIVE").settings(Map.of()).build());
        StaffUser gymAdmin = staffUserRepository.save(StaffUser.builder()
            .gym(gym).email("gym-admin-" + UUID.randomUUID() + "@test.it")
            .passwordHash("h").firstName("A").lastName("B").role(adminRole).active(true).build());
        gymAdminToken = jwtService.generateToken(new StaffUserDetails(gymAdmin));
    }

    @Test
    void platformProvisionExtendSuspendActivateAndOnboardingFlow() throws Exception {
        // 1. Gym admin cannot access /api/platform/**
        mockMvc.perform(get("/api/platform/tenants")
                .header("Authorization", "Bearer " + gymAdminToken))
            .andExpect(status().isForbidden());

        // 2. Platform admin logs in
        MvcResult loginRes = mockMvc.perform(post("/api/platform/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"%s","password":"SuperSecret123!"}
                    """.formatted(platformEmail)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.accessToken").isNotEmpty())
            .andReturn();

        String platformToken = objectMapper.readTree(loginRes.getResponse().getContentAsString())
            .get("accessToken").asText();

        // 3. Provision a new tenant
        String slug = "iron-" + UUID.randomUUID().toString().substring(0, 6);
        String adminEmail = "boss-" + slug + "@iron.it";
        MvcResult createRes = mockMvc.perform(post("/api/platform/tenants")
                .with(csrf())
                .header("Authorization", "Bearer " + platformToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "name": "Iron Gym",
                      "slug": "%s",
                      "planCode": "PRO",
                      "months": 1,
                      "adminEmail": "%s",
                      "adminPassword": "Password123!"
                    }
                    """.formatted(slug, adminEmail)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.slug").value(slug))
            .andExpect(jsonPath("$.status").value("ONBOARDING"))
            .andReturn();

        UUID createdGymId = UUID.fromString(
            objectMapper.readTree(createRes.getResponse().getContentAsString()).get("gymId").asText()
        );

        // 4. Login as new gym admin -> mustChangePassword=true, blocked until changed
        MvcResult gymLoginRes = mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"%s","password":"Password123!"}
                    """.formatted(adminEmail)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.mustChangePassword").value(true))
            .andReturn();
        String newGymToken = objectMapper.readTree(gymLoginRes.getResponse().getContentAsString())
            .get("accessToken").asText();

        mockMvc.perform(post("/api/gym/onboarding/complete")
                .with(csrf())
                .header("Authorization", "Bearer " + newGymToken))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("PASSWORD_CHANGE_REQUIRED"));

        MvcResult changePwRes = mockMvc.perform(post("/api/auth/change-password")
                .with(csrf())
                .header("Authorization", "Bearer " + newGymToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"newPassword\":\"NewSecret123!\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.mustChangePassword").value(false))
            .andReturn();
        newGymToken = objectMapper.readTree(changePwRes.getResponse().getContentAsString())
            .get("accessToken").asText();

        // 5. Complete onboarding
        mockMvc.perform(post("/api/gym/onboarding/complete")
                .with(csrf())
                .header("Authorization", "Bearer " + newGymToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("ACTIVE"));

        // 6. Import CSV members (dryRun=true then dryRun=false)
        MockMultipartFile csv = new MockMultipartFile(
            "file", "members.csv", "text/csv",
            "firstName,lastName,email,phone,fiscalCode,birthDate,sex\nLuca,Verdi,luca@iron.it,3331112222,,1995-03-10,M\n".getBytes(StandardCharsets.UTF_8)
        );
        mockMvc.perform(multipart("/api/users/import?dryRun=false")
                .file(csv)
                .with(csrf())
                .header("Authorization", "Bearer " + newGymToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.importedRows").value(1));

        // 7. Extend license (+3 months)
        mockMvc.perform(post("/api/platform/tenants/" + createdGymId + "/extend")
                .with(csrf())
                .header("Authorization", "Bearer " + platformToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"months\":3}"))
            .andExpect(status().isOk());

        // 8. Suspend -> tenant token immediately rejected (401)
        mockMvc.perform(post("/api/platform/tenants/" + createdGymId + "/suspend")
                .with(csrf())
                .header("Authorization", "Bearer " + platformToken))
            .andExpect(status().isOk());

        mockMvc.perform(get("/api/users")
                .header("Authorization", "Bearer " + newGymToken))
            .andExpect(status().isUnauthorized());

        // 9. Activate -> tenant token works again (200)
        mockMvc.perform(post("/api/platform/tenants/" + createdGymId + "/activate")
                .with(csrf())
                .header("Authorization", "Bearer " + platformToken))
            .andExpect(status().isOk());

        mockMvc.perform(get("/api/users")
                .header("Authorization", "Bearer " + newGymToken))
            .andExpect(status().isOk());

        // 10. Create custom plan, verify duplicate rejected, and change tenant plan
        mockMvc.perform(post("/api/platform/plans")
                .with(csrf())
                .header("Authorization", "Bearer " + platformToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"code":"CUSTOM_VIP","name":"VIP Custom","monthlyPrice":149.00,"annualPrice":1490.00,"maxActiveMembers":500,"maxStaffUsers":20,"active":true}
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.code").value("CUSTOM_VIP"));

        mockMvc.perform(post("/api/platform/plans")
                .with(csrf())
                .header("Authorization", "Bearer " + platformToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"code":"custom_vip","name":"Duplicate","monthlyPrice":10.00}
                    """))
            .andExpect(status().isUnprocessableEntity());

        mockMvc.perform(post("/api/platform/tenants/" + createdGymId + "/plan")
                .with(csrf())
                .header("Authorization", "Bearer " + platformToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"planCode\":\"CUSTOM_VIP\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.planCode").value("CUSTOM_VIP"))
            .andExpect(jsonPath("$.licenseCode").value(org.hamcrest.Matchers.startsWith("LIC-")));

        // 11. Usage KPI endpoint
        MvcResult usageRes = mockMvc.perform(get("/api/platform/usage")
                .header("Authorization", "Bearer " + platformToken))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode usage = objectMapper.readTree(usageRes.getResponse().getContentAsString());
        assertTrue(usage.get("totalGyms").asInt() >= 2);
    }
}
