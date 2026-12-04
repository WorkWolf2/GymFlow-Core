package com.gymflow.app.core.auth;

import com.gymflow.app.core.auth.dto.AuthResponse;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AuthControllerTest {

    private JwtService jwtService;
    private StaffUserRepository staffUserRepository;
    private AuthController authController;
    private StaffUser staffUser;
    private StaffUserDetails userDetails;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "secret", "test-secret-key-at-least-32-bytes-long-for-hs256!");
        ReflectionTestUtils.setField(jwtService, "expirationMs", 3600000L);
        ReflectionTestUtils.setField(jwtService, "refreshExpirationMs", 7200000L);

        staffUserRepository = mock(StaffUserRepository.class);
        AuthenticationManager authManager = mock(AuthenticationManager.class);
        authController = new AuthController(authManager, jwtService, staffUserRepository);

        Gym gym = new Gym();
        gym.setId(UUID.randomUUID());
        gym.setName("Test Gym");

        Role role = new Role();
        role.setName("ADMIN");
        role.setPermissions(Set.of());

        staffUser = new StaffUser();
        staffUser.setId(UUID.randomUUID());
        staffUser.setGym(gym);
        staffUser.setEmail("admin@test.com");
        staffUser.setFirstName("Admin");
        staffUser.setLastName("Test");
        staffUser.setPasswordHash("hash");
        staffUser.setRole(role);
        staffUser.setActive(true);

        userDetails = new StaffUserDetails(staffUser);
        when(staffUserRepository.findByEmailIgnoreCaseAndActiveTrue("admin@test.com"))
            .thenReturn(Optional.of(staffUser));
    }

    @Test
    void refreshRejectsAccessToken() {
        String accessToken = jwtService.generateToken(userDetails);

        ResponseEntity<AuthResponse> response = authController.refresh(
            "Bearer " + accessToken, new MockHttpServletRequest(), new MockHttpServletResponse()
        );

        assertEquals(HttpStatus.UNAUTHORIZED, response.getStatusCode());
    }

    @Test
    void refreshAcceptsValidRefreshToken() {
        String refreshToken = jwtService.generateRefreshToken(userDetails);

        ResponseEntity<AuthResponse> response = authController.refresh(
            "Bearer " + refreshToken, new MockHttpServletRequest(), new MockHttpServletResponse()
        );

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertNotNull(response.getBody().accessToken());
        assertNotNull(response.getBody().refreshToken());
    }

    @Test
    void refreshRejectsMissingOrMalformedBearerHeader() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        MockHttpServletResponse res = new MockHttpServletResponse();
        assertEquals(HttpStatus.UNAUTHORIZED, authController.refresh(null, req, res).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, authController.refresh("Basic abc", req, res).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, authController.refresh("Bearer ", req, res).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, authController.refresh("Bearer not-a-jwt", req, res).getStatusCode());
    }
}
