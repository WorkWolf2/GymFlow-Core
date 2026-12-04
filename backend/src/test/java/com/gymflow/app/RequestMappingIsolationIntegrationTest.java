package com.gymflow.app;

import com.gymflow.app.core.auth.JwtService;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.RoleRepository;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestContainer.class)
@ActiveProfiles("test")
@Transactional
class RequestMappingIsolationIntegrationTest {

    private static final List<String> PUBLIC_API_PREFIXES = List.of(
        "/api/auth/",
        "/api/platform/auth/",
        "/api/public/",
        "/api/access-bridge/",
        "/api/files/download"
    );

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;

    @Autowired
    private MockMvc mockMvc;

    @Autowired private GymRepository gymRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private StaffUserRepository staffUserRepository;
    @Autowired private JwtService jwtService;

    @Test
    void allProtectedApiEndpointsDeclarePreAuthorizeAndRejectUnauthenticatedRequests() throws Exception {
        List<String> missingPreAuthorize = new ArrayList<>();
        List<String> openUnauthenticated = new ArrayList<>();

        for (Map.Entry<RequestMappingInfo, HandlerMethod> entry : handlerMapping.getHandlerMethods().entrySet()) {
            Set<String> patterns = entry.getKey().getPatternValues();
            HandlerMethod hm = entry.getValue();

            for (String pattern : patterns) {
                if (!pattern.startsWith("/api/") || isPublicAllowlisted(pattern)) {
                    continue;
                }

                boolean hasPreAuth = hm.hasMethodAnnotation(PreAuthorize.class)
                    || hm.getBeanType().isAnnotationPresent(PreAuthorize.class);
                if (!hasPreAuth) {
                    missingPreAuthorize.add(entry.getKey().getMethodsCondition().getMethods() + " " + pattern
                        + " (" + hm.getBeanType().getSimpleName() + "#" + hm.getMethod().getName() + ")");
                }

                if (entry.getKey().getMethodsCondition().getMethods().contains(RequestMethod.GET)) {
                    String resolvedPath = pattern.replaceAll("\\{[^}]+\\}", UUID.randomUUID().toString());
                    int status = mockMvc.perform(get(resolvedPath)).andReturn().getResponse().getStatus();
                    if (status != 401 && status != 403) {
                        openUnauthenticated.add("GET " + resolvedPath + " -> HTTP " + status);
                    }
                }
            }
        }

        assertTrue(missingPreAuthorize.isEmpty(),
            "Protected /api/** endpoints missing @PreAuthorize: " + missingPreAuthorize);
        assertTrue(openUnauthenticated.isEmpty(),
            "Protected GET /api/** endpoints accessible without auth: " + openUnauthenticated);
    }

    @Test
    void gymAdminCannotAccessAnyPlatformEndpoint() throws Exception {
        Gym gym = gymRepository.save(Gym.builder()
            .name("Audit Gym").slug("audit-gym-" + UUID.randomUUID().toString().substring(0, 6))
            .active(true).status("ACTIVE").build());
        Role adminRole = roleRepository.findByName("ADMIN").orElseThrow();
        StaffUser staff = staffUserRepository.save(StaffUser.builder()
            .gym(gym).email("audit-" + UUID.randomUUID() + "@gymflow.it")
            .passwordHash("hash").firstName("A").lastName("B").role(adminRole).active(true).build());
        String gymToken = jwtService.generateToken(new StaffUserDetails(staff));

        List<String> leakedPlatformEndpoints = new ArrayList<>();
        for (Map.Entry<RequestMappingInfo, HandlerMethod> entry : handlerMapping.getHandlerMethods().entrySet()) {
            if (!entry.getKey().getMethodsCondition().getMethods().contains(RequestMethod.GET)) {
                continue;
            }
            for (String pattern : entry.getKey().getPatternValues()) {
                if (!pattern.startsWith("/api/platform/") || pattern.startsWith("/api/platform/auth/")) {
                    continue;
                }
                String resolvedPath = pattern.replaceAll("\\{[^}]+\\}", UUID.randomUUID().toString());
                int status = mockMvc.perform(get(resolvedPath)
                        .header("Authorization", "Bearer " + gymToken))
                    .andReturn().getResponse().getStatus();
                if (status != 403 && status != 401) {
                    leakedPlatformEndpoints.add("GET " + resolvedPath + " -> HTTP " + status);
                }
            }
        }

        assertTrue(leakedPlatformEndpoints.isEmpty(),
            "Platform endpoints reachable by gym admin: " + leakedPlatformEndpoints);
    }

    private boolean isPublicAllowlisted(String pattern) {
        return PUBLIC_API_PREFIXES.stream().anyMatch(pattern::startsWith);
    }
}
