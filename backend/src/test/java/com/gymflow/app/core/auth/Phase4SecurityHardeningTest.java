package com.gymflow.app.core.auth;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.auth.ratelimit.ClientIpResolver;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.Permission;
import com.gymflow.app.core.staff.PermissionRepository;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.RoleRepository;
import com.gymflow.app.core.staff.RoleService;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.core.staff.dto.RoleRequest;
import com.gymflow.app.platform.entity.SaasSubscription;
import com.gymflow.app.platform.repository.SaasSubscriptionRepository;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.security.SecretCryptoService;
import com.gymflow.app.shared.security.SsrfValidator;
import com.gymflow.app.shared.service.RealtimeEventService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class Phase4SecurityHardeningTest {

    @Test
    void roleServiceBlocksSuperadminAndPlatformPermissions() {
        RoleRepository roleRepo = mock(RoleRepository.class);
        PermissionRepository permRepo = mock(PermissionRepository.class);
        StaffUserRepository staffRepo = mock(StaffUserRepository.class);
        GymRepository gymRepo = mock(GymRepository.class);
        AuditService audit = mock(AuditService.class);
        RealtimeEventService rt = mock(RealtimeEventService.class);

        RoleService roleService = new RoleService(roleRepo, permRepo, staffRepo, gymRepo, audit, rt);
        UUID gymId = UUID.randomUUID();

        assertThrows(BusinessException.class, () ->
            roleService.createCustomRole(gymId, new RoleRequest("SUPERADMIN", "Escalation", Set.of("USER_READ")))
        );
        assertThrows(BusinessException.class, () ->
            roleService.createCustomRole(gymId, new RoleRequest("PLATFORM_ADMIN", "Escalation", Set.of("USER_READ")))
        );

        Permission platformPerm = Permission.builder().id(99L).name("BACKUP_DOWNLOAD").scope("PLATFORM").build();
        when(permRepo.findByNameIn(Set.of("BACKUP_DOWNLOAD"))).thenReturn(List.of(platformPerm));

        assertThrows(BusinessException.class, () ->
            roleService.createCustomRole(gymId, new RoleRequest("CUSTOM_OK", "Test", Set.of("BACKUP_DOWNLOAD")))
        );
    }

    @Test
    void clientIpResolverIgnoresSpoofedForwardedHeaders() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setRemoteAddr("198.51.100.10");
        req.addHeader("X-Forwarded-For", "1.2.3.4");
        req.addHeader("X-Real-IP", "5.6.7.8");

        assertEquals("198.51.100.10", ClientIpResolver.resolveClientIp(req));
    }

    @Test
    void ssrfValidatorBlocksInternalAndMetadataHosts() {
        assertThrows(IllegalArgumentException.class, () -> SsrfValidator.validatePublicHost("127.0.0.1"));
        assertThrows(IllegalArgumentException.class, () -> SsrfValidator.validatePublicHost("169.254.169.254"));
        assertThrows(IllegalArgumentException.class, () -> SsrfValidator.validatePublicHost("10.0.0.5"));
        assertThrows(IllegalArgumentException.class, () -> SsrfValidator.validatePublicHost("192.168.1.1"));
        assertThrows(IllegalArgumentException.class, () -> SsrfValidator.validatePublicHost("localhost"));
        assertThrows(IllegalArgumentException.class, () -> SsrfValidator.validatePublicHost("postgres"));

        assertThrows(IllegalArgumentException.class, () -> SsrfValidator.validateHardwareHost("169.254.169.254"));
        assertThrows(IllegalArgumentException.class, () -> SsrfValidator.validateHardwareHost("localhost"));
        assertDoesNotThrow(() -> SsrfValidator.validateHardwareHost("192.168.1.200"));
    }

    @Test
    void secretCryptoServiceEncryptsAndDecryptsAndReadsLegacyPlaintext() {
        SecretCryptoService crypto = new SecretCryptoService("my-32-byte-test-secret-key-123456");
        String encrypted = crypto.encrypt("smtp-secret-pass");
        assertTrue(encrypted.startsWith("enc:"));
        assertNotEquals("smtp-secret-pass", encrypted);
        assertEquals("smtp-secret-pass", crypto.decrypt(encrypted));
        assertEquals("legacy-plaintext", crypto.decrypt("legacy-plaintext"));
    }

    @Test
    void tenantLicenseValidatorRejectsSuspendedOrExpiredLicense() {
        SaasSubscriptionRepository subRepo = mock(SaasSubscriptionRepository.class);
        TenantLicenseValidator validator = new TenantLicenseValidator(subRepo);

        Gym activeGym = Gym.builder().id(UUID.randomUUID()).name("A").slug("a").active(true).status("ACTIVE").build();
        when(subRepo.findTopByGymIdOrderByCreatedAtDesc(activeGym.getId())).thenReturn(
            Optional.of(SaasSubscription.builder()
                .gym(activeGym)
                .status("ACTIVE")
                .currentPeriodEnd(OffsetDateTime.now().plusDays(10))
                .build())
        );
        assertTrue(validator.isGymAndLicenseActive(activeGym));

        // Expired license
        when(subRepo.findTopByGymIdOrderByCreatedAtDesc(activeGym.getId())).thenReturn(
            Optional.of(SaasSubscription.builder()
                .gym(activeGym)
                .status("ACTIVE")
                .currentPeriodEnd(OffsetDateTime.now().minusMinutes(5))
                .build())
        );
        assertFalse(validator.isGymAndLicenseActive(activeGym));

        // Suspended gym
        Gym suspendedGym = Gym.builder().id(UUID.randomUUID()).name("S").slug("s").active(true).status("SUSPENDED").build();
        assertFalse(validator.isGymAndLicenseActive(suspendedGym));
    }

    @Test
    void jwtServiceRejectsRefreshTokenAndMismatchedTokenVersion() {
        JwtService jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "secret", "test-secret-key-at-least-32-bytes-long-for-hs256!");
        ReflectionTestUtils.setField(jwtService, "expirationMs", 3600000L);
        ReflectionTestUtils.setField(jwtService, "refreshExpirationMs", 7200000L);

        Gym gym = Gym.builder().id(UUID.randomUUID()).name("G").slug("g").active(true).status("ACTIVE").build();
        Role role = Role.builder().id(1L).name("ADMIN").permissions(Set.of()).build();
        StaffUser staff = StaffUser.builder()
            .id(UUID.randomUUID()).email("a@g.it").passwordHash("h").firstName("A").lastName("B")
            .gym(gym).role(role).active(true).tokenVersion(1L).build();
        StaffUserDetails details = new StaffUserDetails(staff);

        String access = jwtService.generateToken(details);
        String refresh = jwtService.generateRefreshToken(details);

        assertTrue(jwtService.isAccessTokenValid(access, details));
        assertFalse(jwtService.isAccessTokenValid(refresh, details));
        assertTrue(jwtService.isRefreshTokenValid(refresh, details));

        // Bump tokenVersion -> old token must be rejected
        staff.setTokenVersion(2L);
        StaffUserDetails bumped = new StaffUserDetails(staff);
        assertFalse(jwtService.isAccessTokenValid(access, bumped));
        assertFalse(jwtService.isRefreshTokenValid(refresh, bumped));
    }
}
