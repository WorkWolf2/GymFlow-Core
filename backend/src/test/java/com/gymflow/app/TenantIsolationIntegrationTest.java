package com.gymflow.app;

import com.gymflow.app.access.entity.NfcTag;
import com.gymflow.app.access.repository.NfcTagRepository;
import com.gymflow.app.core.auth.JwtService;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymCounterService;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.RoleRepository;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.platform.entity.SaasSubscription;
import com.gymflow.app.platform.entity.TenantPlan;
import com.gymflow.app.platform.repository.SaasSubscriptionRepository;
import com.gymflow.app.platform.repository.TenantPlanRepository;
import com.gymflow.app.platform.service.EntitlementService;
import com.gymflow.app.shared.exception.BusinessException;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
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
class TenantIsolationIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private GymRepository gymRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private StaffUserRepository staffUserRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private NfcTagRepository nfcTagRepository;
    @Autowired private TenantPlanRepository tenantPlanRepository;
    @Autowired private SaasSubscriptionRepository saasSubscriptionRepository;
    @Autowired private JwtService jwtService;
    @Autowired private GymCounterService gymCounterService;
    @Autowired private EntitlementService entitlementService;
    @Autowired private EntityManager entityManager;

    private Gym gymA;
    private Gym gymB;
    private Gym gymCSuspended;
    private User userB;
    private String tokenAdminA;
    private String tokenAdminC;

    @BeforeEach
    void setUp() {
        Role adminRole = roleRepository.findByName("ADMIN").orElseThrow();
        TenantPlan basePlan = tenantPlanRepository.findAll().stream()
            .filter(p -> "BASE".equals(p.getCode()))
            .findFirst()
            .orElseThrow();

        gymA = gymRepository.save(Gym.builder()
            .name("Gym Alpha").slug("alpha-" + UUID.randomUUID().toString().substring(0, 6))
            .active(true).status("ACTIVE").settings(Map.of()).build());

        gymB = gymRepository.save(Gym.builder()
            .name("Gym Beta").slug("beta-" + UUID.randomUUID().toString().substring(0, 6))
            .active(true).status("ACTIVE").settings(Map.of()).build());

        gymCSuspended = gymRepository.save(Gym.builder()
            .name("Gym Gamma").slug("gamma-" + UUID.randomUUID().toString().substring(0, 6))
            .active(false).status("SUSPENDED").settings(Map.of()).build());

        saasSubscriptionRepository.save(SaasSubscription.builder()
            .gym(gymA).plan(basePlan).status("ACTIVE")
            .currentPeriodEnd(OffsetDateTime.now().plusDays(30)).build());

        StaffUser adminA = staffUserRepository.save(StaffUser.builder()
            .gym(gymA).email("admin-a-" + UUID.randomUUID() + "@test.it")
            .passwordHash("hash").firstName("Admin").lastName("A").role(adminRole).active(true).build());

        StaffUser adminC = staffUserRepository.save(StaffUser.builder()
            .gym(gymCSuspended).email("admin-c-" + UUID.randomUUID() + "@test.it")
            .passwordHash("hash").firstName("Admin").lastName("C").role(adminRole).active(true).build());

        userB = userRepository.save(User.builder()
            .gym(gymB).clientCode(1L).firstName("Mario").lastName("Beta")
            .email("mario@beta.it").active(true).build());

        nfcTagRepository.save(NfcTag.builder()
            .gym(gymB).tagUid("DEAD1234").user(userB).active(true).build());

        tokenAdminA = jwtService.generateToken(new StaffUserDetails(adminA));
        tokenAdminC = jwtService.generateToken(new StaffUserDetails(adminC));
        entityManager.flush();
    }

    @Test
    void backupControllerIsForbiddenForGymAdmin() throws Exception {
        mockMvc.perform(get("/api/backup/status")
                .header("Authorization", "Bearer " + tokenAdminA))
            .andExpect(status().isForbidden());
    }

    @Test
    void suspendedGymTokenIsRejectedImmediately() throws Exception {
        mockMvc.perform(get("/api/users")
                .header("Authorization", "Bearer " + tokenAdminC))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void crossTenantIdorsAreBlocked() throws Exception {
        // 1. EmailController cannot send email to Gym B user
        mockMvc.perform(post("/api/emails/send")
                .with(csrf())
                .header("Authorization", "Bearer " + tokenAdminA)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"userId":"%s","subject":"Test","body":"Hello"}
                    """.formatted(userB.getId())))
            .andExpect(status().isNotFound());

        // 2. NfcController cannot unassign Gym B tag
        mockMvc.perform(delete("/api/nfc/DEAD1234/unassign")
                .with(csrf())
                .header("Authorization", "Bearer " + tokenAdminA))
            .andExpect(status().isNotFound());

        // 3. AccessController returns empty list for Gym B userId
        mockMvc.perform(get("/api/accesses/user/" + userB.getId())
                .header("Authorization", "Bearer " + tokenAdminA))
            .andExpect(status().isOk())
            .andExpect(content().json("[]"));

        // 4. ReceiptController returns empty list for Gym B userId
        mockMvc.perform(get("/api/receipts/user/" + userB.getId())
                .header("Authorization", "Bearer " + tokenAdminA))
            .andExpect(status().isOk())
            .andExpect(content().json("[]"));
    }

    @Test
    void publicBookingRequiresValidActiveSlugOrGymId() throws Exception {
        // Missing slug/gymId -> 404 (no findFirst fallback!)
        mockMvc.perform(get("/api/public/reservations/gym"))
            .andExpect(status().isNotFound());

        // Active gym by slug -> 200
        mockMvc.perform(get("/api/public/reservations/gym").param("slug", gymA.getSlug()))
            .andExpect(status().isOk());

        // Suspended gym by slug -> 422
        mockMvc.perform(get("/api/public/reservations/gym").param("slug", gymCSuspended.getSlug()))
            .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void gymCountersAreIndependentPerTenant() {
        long a1 = gymCounterService.nextClientCode(gymA.getId());
        long a2 = gymCounterService.nextClientCode(gymA.getId());
        long b1 = gymCounterService.nextClientCode(gymB.getId());

        assertEquals(1L, a1);
        assertEquals(2L, a2);
        assertEquals(1L, b1);
    }

    @Test
    void entitlementServiceEnforcesPlanFeatureFlags() {
        assertTrue(entitlementService.isFeatureEnabled(gymA.getId(), "PUBLIC_BOOKING"));
        assertFalse(entitlementService.isFeatureEnabled(gymA.getId(), "BULK_EMAIL"));
        assertThrows(BusinessException.class, () ->
            entitlementService.requireFeature(gymA.getId(), "BULK_EMAIL")
        );
    }

    @Test
    void authMeAndSuspendedRouteWork() throws Exception {
        mockMvc.perform(get("/api/auth/me")
                .header("Authorization", "Bearer " + tokenAdminA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.gymId").value(gymA.getId().toString()))
            .andExpect(jsonPath("$.gymName").value("Gym Alpha"));

        mockMvc.perform(get("/suspended"))
            .andExpect(status().isOk());
    }
}
