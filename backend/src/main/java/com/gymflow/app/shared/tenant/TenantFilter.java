package com.gymflow.app.shared.tenant;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.lang.reflect.Method;
import java.util.UUID;

/**
 * Populates {@link TenantContext} and logging MDC from the authenticated principal
 * and guarantees cleanup in {@code finally}.
 */
public class TenantFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
    ) throws ServletException, IOException {
        try {
            populateFromAuthentication(SecurityContextHolder.getContext().getAuthentication());
            filterChain.doFilter(request, response);
        } finally {
            TenantContext.clear();
        }
    }

    private void populateFromAuthentication(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return;
        }
        Object principal = authentication.getPrincipal();
        if (principal == null || "anonymousUser".equals(principal)) {
            return;
        }

        UUID gymId = extractUuid(principal, "getGymId");
        if (gymId != null) {
            TenantContext.setGymId(gymId);
        }
        UUID userId = extractUuid(principal, "getUserId");
        if (userId != null) {
            MDC.put(TenantContext.MDC_USER_ID, userId.toString());
        }
    }

    private UUID extractUuid(Object target, String getterName) {
        try {
            Method method = target.getClass().getMethod(getterName);
            Object value = method.invoke(target);
            return value instanceof UUID uuid ? uuid : null;
        } catch (ReflectiveOperationException e) {
            return null;
        }
    }
}
