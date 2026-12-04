package com.gymflow.app;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.gymflow.app.access.entity.NfcTag;
import com.gymflow.app.access.nfc.NfcAccessValidator;
import com.gymflow.app.access.repository.NfcTagRepository;
import com.gymflow.app.core.auth.JwtService;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.RoleRepository;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.members.entity.MedicalCertificate;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.MedicalCertificateRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.subscriptions.entity.SubscriptionType;
import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import com.gymflow.app.subscriptions.repository.SubscriptionTypeRepository;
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

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestContainer.class)
@ActiveProfiles("test")
@Transactional
class AccessBridgeMultiTenantIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private GymRepository gymRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private StaffUserRepository staffUserRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private NfcTagRepository nfcTagRepository;
    @Autowired private SubscriptionTypeRepository subscriptionTypeRepository;
    @Autowired private SubscriptionRepository subscriptionRepository;
    @Autowired private MedicalCertificateRepository medicalCertificateRepository;
    @Autowired private NfcAccessValidator nfcAccessValidator;
    @Autowired private JwtService jwtService;
    @Autowired private PasswordEncoder passwordEncoder;

    private Gym gymA;
    private Gym gymB;
    private String adminTokenA;
    private String adminTokenB;

    @BeforeEach
    void setUp() {
        gymA = gymRepository.save(Gym.builder().name("Gym Alpha").slug("gym-alpha-hw").active(true).status("ACTIVE").build());
        gymB = gymRepository.save(Gym.builder().name("Gym Beta").slug("gym-beta-hw").active(true).status("ACTIVE").build());

        Role adminRole = roleRepository.findByName("ADMIN").orElseThrow();
        StaffUser staffA = staffUserRepository.save(StaffUser.builder()
            .gym(gymA).email("alpha-hw@gymflow.it").passwordHash(passwordEncoder.encode("Secret123!"))
            .firstName("Mario").lastName("Alpha").role(adminRole).active(true).build());
        StaffUser staffB = staffUserRepository.save(StaffUser.builder()
            .gym(gymB).email("beta-hw@gymflow.it").passwordHash(passwordEncoder.encode("Secret123!"))
            .firstName("Luigi").lastName("Beta").role(adminRole).active(true).build());

        adminTokenA = jwtService.generateToken(new StaffUserDetails(staffA));
        adminTokenB = jwtService.generateToken(new StaffUserDetails(staffB));

        seedActiveMemberWithTag(gymA, "Mario AlphaMember", 1001L, "AABBCCDD");
        seedActiveMemberWithTag(gymB, "Luigi BetaMember", 1001L, "AABBCCDD");
    }

    private void seedActiveMemberWithTag(Gym gym, String fullName, long clientCode, String tagUid) {
        String[] parts = fullName.split(" ", 2);
        User u = userRepository.save(User.builder()
            .gym(gym).firstName(parts[0]).lastName(parts[1]).clientCode(clientCode).active(true).build());
        nfcTagRepository.save(NfcTag.builder().gym(gym).user(u).tagUid(tagUid).active(true).build());

        SubscriptionType subType = subscriptionTypeRepository.save(SubscriptionType.builder()
            .gym(gym).name("Mensile").type(SubscriptionTypeEnum.ABBONAMENTO)
            .basePrice(BigDecimal.valueOf(50)).active(true).build());
        SubscriptionType insType = subscriptionTypeRepository.save(SubscriptionType.builder()
            .gym(gym).name("Assicurazione").type(SubscriptionTypeEnum.ASSICURAZIONE)
            .basePrice(BigDecimal.valueOf(20)).active(true).build());

        subscriptionRepository.save(Subscription.builder()
            .user(u).subscriptionType(subType)
            .startDate(LocalDate.now().minusDays(1)).endDate(LocalDate.now().plusDays(29))
            .price(BigDecimal.valueOf(50)).build());
        subscriptionRepository.save(Subscription.builder()
            .user(u).subscriptionType(insType)
            .startDate(LocalDate.now().minusDays(1)).endDate(LocalDate.now().plusDays(364))
            .price(BigDecimal.valueOf(20)).build());
        medicalCertificateRepository.save(MedicalCertificate.builder()
            .user(u).issuedDate(LocalDate.now().minusDays(10)).expiryDate(LocalDate.now().plusMonths(6)).build());
    }

    @Test
    void bridgeDeviceAuth_isolatesSameTagAndClientCodeAcrossTenants_andBlocksRevokedOrCrossTenant() throws Exception {
        // 1. Create device keys for Gym A and Gym B
        String keyA = createDeviceAndGetKey(adminTokenA, "Tornello A");
        String keyB = createDeviceAndGetKey(adminTokenB, "Tornello B");

        // 2. Missing or invalid key -> 401
        mockMvc.perform(post("/api/access-bridge/validate")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("tagUid", "AABBCCDD"))))
            .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/access-bridge/cards")
                .header("X-Access-Bridge-Key", "invalid-key"))
            .andExpect(status().isUnauthorized());

        // 3. Cross-tenant gymId query param on /cards -> 401
        mockMvc.perform(get("/api/access-bridge/cards")
                .header("X-Access-Bridge-Key", keyA)
                .param("gymId", gymB.getId().toString()))
            .andExpect(status().isUnauthorized());

        // 4. Same tagUid AABBCCDD validated by Key A -> Mario AlphaMember
        MvcResult resA = mockMvc.perform(post("/api/access-bridge/validate")
                .header("X-Access-Bridge-Key", keyA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("tagUid", "AABBCCDD"))))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode jsonA = objectMapper.readTree(resA.getResponse().getContentAsString());
        assertTrue(jsonA.path("granted").asBoolean());
        assertEquals("Mario AlphaMember", jsonA.path("userFullName").asText());

        // 5. Same tagUid AABBCCDD validated by Key B -> Luigi BetaMember
        MvcResult resB = mockMvc.perform(post("/api/access-bridge/validate")
                .header("X-Access-Bridge-Key", keyB)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("tagUid", "AABBCCDD"))))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode jsonB = objectMapper.readTree(resB.getResponse().getContentAsString());
        assertTrue(jsonB.path("granted").asBoolean());
        assertEquals("Luigi BetaMember", jsonB.path("userFullName").asText());

        // 6. Revoke device A -> keyA stops working (401)
        MvcResult listA = mockMvc.perform(get("/api/gym/devices")
                .header("Authorization", "Bearer " + adminTokenA))
            .andExpect(status().isOk())
            .andReturn();
        String deviceIdA = objectMapper.readTree(listA.getResponse().getContentAsString()).get(0).path("id").asText();

        mockMvc.perform(delete("/api/gym/devices/" + deviceIdA)
                .with(csrf())
                .header("Authorization", "Bearer " + adminTokenA))
            .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/access-bridge/validate")
                .header("X-Access-Bridge-Key", keyA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("tagUid", "AABBCCDD"))))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void nfcAccessValidator_requiresNonNullGymId() {
        assertThrows(IllegalArgumentException.class, () -> nfcAccessValidator.validate("AABBCCDD", null));
    }

    private String createDeviceAndGetKey(String bearerToken, String name) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/gym/devices")
                .with(csrf())
                .header("Authorization", "Bearer " + bearerToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("deviceName", name, "deviceType", "BRIDGE_WS"))))
            .andExpect(status().isOk())
            .andReturn();
        String rawKey = objectMapper.readTree(res.getResponse().getContentAsString()).path("apiKey").asText();
        assertTrue(rawKey.startsWith("gf_dev_"));
        return rawKey;
    }
}
