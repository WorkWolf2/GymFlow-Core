package com.gymflow.app.shared.tenant;

import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.shared.config.AsyncConfig;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.core.task.TaskDecorator;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class TenantContextAndFilterTest {

    @AfterEach
    void tearDown() {
        TenantContext.clear();
        SecurityContextHolder.clearContext();
        MDC.clear();
    }

    @Test
    void runInTenantRestoresPreviousContextEvenOnException() {
        UUID gymA = UUID.randomUUID();
        UUID gymB = UUID.randomUUID();
        TenantContext.setGymId(gymA);

        assertThrows(IllegalStateException.class, () ->
            TenantContext.runInTenant(gymB, () -> {
                assertEquals(gymB, TenantContext.getGymId());
                assertEquals(gymB.toString(), MDC.get(TenantContext.MDC_GYM_ID));
                throw new IllegalStateException("boom");
            })
        );

        assertEquals(gymA, TenantContext.getGymId());
        assertEquals(gymA.toString(), MDC.get(TenantContext.MDC_GYM_ID));
    }

    @Test
    void tenantFilterPopulatesAndClearsContextAndMdc() throws Exception {
        UUID gymId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        StaffUserDetails principal = createPrincipal(gymId, staffId);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );

        TenantFilter filter = new TenantFilter();
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/users");
        MockHttpServletResponse response = new MockHttpServletResponse();

        AtomicReference<UUID> insideGymId = new AtomicReference<>();
        AtomicReference<String> insideMdcGym = new AtomicReference<>();
        AtomicReference<String> insideMdcUser = new AtomicReference<>();

        FilterChain chain = (req, res) -> {
            insideGymId.set(TenantContext.getGymId());
            insideMdcGym.set(MDC.get(TenantContext.MDC_GYM_ID));
            insideMdcUser.set(MDC.get(TenantContext.MDC_USER_ID));
        };

        filter.doFilter(request, response, chain);

        assertEquals(gymId, insideGymId.get());
        assertEquals(gymId.toString(), insideMdcGym.get());
        assertEquals(staffId.toString(), insideMdcUser.get());

        // Must be cleared after filter completes
        assertNull(TenantContext.getGymId());
        assertNull(MDC.get(TenantContext.MDC_GYM_ID));
        assertNull(MDC.get(TenantContext.MDC_USER_ID));
    }

    @Test
    void tenantFilterClearsContextOnDownstreamException() {
        UUID gymId = UUID.randomUUID();
        StaffUserDetails principal = createPrincipal(gymId, UUID.randomUUID());
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );

        TenantFilter filter = new TenantFilter();
        FilterChain failingChain = (req, res) -> {
            throw new ServletException("downstream failure");
        };

        assertThrows(ServletException.class, () ->
            filter.doFilter(new MockHttpServletRequest(), new MockHttpServletResponse(), failingChain)
        );

        assertNull(TenantContext.getGymId());
        assertNull(MDC.get(TenantContext.MDC_GYM_ID));
    }

    @Test
    void asyncTaskDecoratorPropagatesAndCleansUpTenantContext() throws Exception {
        UUID gymId = UUID.randomUUID();
        StaffUserDetails principal = createPrincipal(gymId, UUID.randomUUID());
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );
        TenantContext.setGymId(gymId);

        TaskDecorator decorator = new AsyncConfig().contextPropagatingDecorator();
        AtomicReference<UUID> workerGymId = new AtomicReference<>();
        AtomicReference<String> workerMdcGym = new AtomicReference<>();
        AtomicReference<Object> workerPrincipal = new AtomicReference<>();

        Runnable decorated = decorator.decorate(() -> {
            workerGymId.set(TenantContext.getGymId());
            workerMdcGym.set(MDC.get(TenantContext.MDC_GYM_ID));
            workerPrincipal.set(SecurityContextHolder.getContext().getAuthentication().getPrincipal());
        });

        AtomicReference<UUID> postRunWorkerGym = new AtomicReference<>();
        Thread worker = new Thread(() -> {
            decorated.run();
            postRunWorkerGym.set(TenantContext.getGymId());
        });
        worker.start();
        worker.join();

        assertEquals(gymId, workerGymId.get());
        assertEquals(gymId.toString(), workerMdcGym.get());
        assertSame(principal, workerPrincipal.get());
        assertNull(postRunWorkerGym.get());
    }

    private StaffUserDetails createPrincipal(UUID gymId, UUID staffId) {
        Gym gym = new Gym();
        gym.setId(gymId);
        gym.setName("Test Gym");
        gym.setActive(true);

        Role role = new Role();
        role.setName("ADMIN");
        role.setPermissions(Set.of());

        StaffUser staff = new StaffUser();
        staff.setId(staffId);
        staff.setEmail("admin@test.it");
        staff.setPasswordHash("hash");
        staff.setActive(true);
        staff.setGym(gym);
        staff.setRole(role);
        return new StaffUserDetails(staff);
    }
}
