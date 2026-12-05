package com.gymflow.app.shared.controller;

import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.platform.entity.TenantPlan;
import com.gymflow.app.platform.service.EntitlementService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.ui.ExtendedModelMap;
import org.springframework.ui.Model;

import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WebControllerFeatureGateTest {

    @Mock
    private GymRepository gymRepository;

    @Mock
    private EntitlementService entitlementService;

    @InjectMocks
    private WebController webController;

    private Authentication staffAuth(UUID gymId) {
        Gym gym = Gym.builder().id(gymId).name("Test Gym").slug("test-gym").active(true).build();
        Role role = Role.builder().name("ADMIN").permissions(Set.of()).build();
        StaffUser staff = StaffUser.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .email("admin@test.it")
            .passwordHash("hash")
            .firstName("Mario")
            .lastName("Rossi")
            .role(role)
            .active(true)
            .build();
        StaffUserDetails details = new StaffUserDetails(staff);
        return new UsernamePasswordAuthenticationToken(details, null, details.getAuthorities());
    }

    @Test
    void emailsReturnsFeatureLockedWhenBulkEmailDisabled() {
        UUID gymId = UUID.randomUUID();
        Authentication auth = staffAuth(gymId);
        Model model = new ExtendedModelMap();

        when(entitlementService.isFeatureEnabled(gymId, "BULK_EMAIL")).thenReturn(false);
        when(entitlementService.resolveActivePlan(gymId)).thenReturn(Optional.of(
            TenantPlan.builder().code("BASE").name("Base").features(Map.of("BULK_EMAIL", false)).build()
        ));

        String view = webController.emails(auth, model);

        assertEquals("feature-locked", view);
        assertEquals("BULK_EMAIL", model.getAttribute("lockedFeatureKey"));
        assertEquals("Base", model.getAttribute("currentPlanName"));
        assertEquals(false, model.getAttribute("hideNav"));
    }

    @Test
    void reservationsReturnsFeatureLockedWhenPublicBookingDisabled() {
        UUID gymId = UUID.randomUUID();
        Authentication auth = staffAuth(gymId);
        Model model = new ExtendedModelMap();

        when(entitlementService.isFeatureEnabled(gymId, "PUBLIC_BOOKING")).thenReturn(false);
        when(entitlementService.resolveActivePlan(gymId)).thenReturn(Optional.of(
            TenantPlan.builder().code("NO_BOOKING").name("Solo Desk").features(Map.of("PUBLIC_BOOKING", false)).build()
        ));

        String view = webController.reservations(auth, model);

        assertEquals("feature-locked", view);
        assertEquals("PUBLIC_BOOKING", model.getAttribute("lockedFeatureKey"));
        assertEquals("Solo Desk", model.getAttribute("currentPlanName"));
    }

    @Test
    void emailsReturnsEmailsViewWhenBulkEmailEnabled() {
        UUID gymId = UUID.randomUUID();
        Authentication auth = staffAuth(gymId);
        Model model = new ExtendedModelMap();

        when(entitlementService.isFeatureEnabled(gymId, "BULK_EMAIL")).thenReturn(true);

        String view = webController.emails(auth, model);

        assertEquals("emails", view);
    }

    @Test
    void clientsReturnsLicenseExpiredWhenLicenseInvalid() {
        UUID gymId = UUID.randomUUID();
        Gym gym = Gym.builder().id(gymId).name("Expired Gym").slug("expired-gym").active(true).status("ACTIVE").build();
        Role role = Role.builder().name("ADMIN").permissions(Set.of()).build();
        StaffUser staff = StaffUser.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .email("admin@expired.it")
            .passwordHash("hash")
            .firstName("Mario")
            .lastName("Rossi")
            .role(role)
            .active(true)
            .build();
        StaffUserDetails details = new StaffUserDetails(staff, gym, role, false);
        Authentication auth = new UsernamePasswordAuthenticationToken(details, null, details.getAuthorities());
        Model model = new ExtendedModelMap();

        when(entitlementService.resolveActivePlan(gymId)).thenReturn(Optional.of(
            TenantPlan.builder().code("PRO").name("Pro").build()
        ));

        String view = webController.clients(auth, model);

        assertEquals("license-expired", view);
        assertEquals("Pro", model.getAttribute("currentPlanName"));
        assertTrue(details.isEnabled());
        assertFalse(details.isLicenseValid());
    }

    @Test
    void clientsRedirectsToChangePasswordWhenMustChangePasswordTrue() {
        UUID gymId = UUID.randomUUID();
        Gym gym = Gym.builder().id(gymId).name("New Gym").slug("new-gym").active(true).status("ONBOARDING").build();
        Role role = Role.builder().name("ADMIN").permissions(Set.of()).build();
        StaffUser staff = StaffUser.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .email("admin@new.it")
            .passwordHash("hash")
            .firstName("Mario")
            .lastName("Rossi")
            .role(role)
            .active(true)
            .mustChangePassword(true)
            .build();
        StaffUserDetails details = new StaffUserDetails(staff, gym, role, true);
        Authentication auth = new UsernamePasswordAuthenticationToken(details, null, details.getAuthorities());
        Model model = new ExtendedModelMap();

        String view = webController.clients(auth, model);

        assertEquals("redirect:/change-password", view);
    }
}
