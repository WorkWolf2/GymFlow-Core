package com.gymflow.app.core.auth;

import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import org.junit.jupiter.api.Test;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class JwtServiceTest {

    @Test
    void initGeneratesEphemeralSecretWhenBlankOutsideProd() {
        Environment env = mock(Environment.class);
        when(env.acceptsProfiles(any(Profiles.class))).thenReturn(false);

        JwtService jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "environment", env);
        ReflectionTestUtils.setField(jwtService, "secret", "");
        ReflectionTestUtils.setField(jwtService, "expirationMs", 3600000L);
        ReflectionTestUtils.setField(jwtService, "refreshExpirationMs", 7200000L);

        jwtService.initAndValidateSecret();

        String generated = (String) ReflectionTestUtils.getField(jwtService, "secret");
        assertNotNull(generated);
        assertFalse(generated.isBlank());

        StaffUserDetails user = buildUser();
        String token = jwtService.generateToken(user);
        assertTrue(jwtService.isTokenValid(token, user));
        assertFalse(jwtService.isRefreshToken(token));
    }

    @Test
    void initBlocksBlankSecretInProd() {
        Environment env = mock(Environment.class);
        when(env.acceptsProfiles(any(Profiles.class))).thenReturn(true);

        JwtService jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "environment", env);
        ReflectionTestUtils.setField(jwtService, "secret", "");

        assertThrows(IllegalStateException.class, jwtService::initAndValidateSecret);
    }

    @Test
    void initBlocksKnownDefaultSecret() {
        Environment env = mock(Environment.class);
        when(env.acceptsProfiles(any(Profiles.class))).thenReturn(false);

        JwtService jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "environment", env);
        ReflectionTestUtils.setField(jwtService, "secret", "gymsaas-super-secret-key-change-in-production-minimum-256-bits");

        assertThrows(IllegalStateException.class, jwtService::initAndValidateSecret);
    }

    @Test
    void initBlocksShortSecretInProd() {
        Environment env = mock(Environment.class);
        when(env.acceptsProfiles(any(Profiles.class))).thenReturn(true);

        JwtService jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "environment", env);
        ReflectionTestUtils.setField(jwtService, "secret", "too-short-secret");

        assertThrows(IllegalStateException.class, jwtService::initAndValidateSecret);
    }

    private StaffUserDetails buildUser() {
        Gym gym = new Gym();
        gym.setId(UUID.randomUUID());
        Role role = new Role();
        role.setName("ADMIN");
        role.setPermissions(Set.of());
        StaffUser staff = new StaffUser();
        staff.setId(UUID.randomUUID());
        staff.setGym(gym);
        staff.setEmail("admin@test.com");
        staff.setPasswordHash("hash");
        staff.setRole(role);
        staff.setActive(true);
        return new StaffUserDetails(staff);
    }
}
