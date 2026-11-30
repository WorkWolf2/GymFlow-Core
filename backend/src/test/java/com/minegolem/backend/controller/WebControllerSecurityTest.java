package com.minegolem.backend.controller;

import com.minegolem.backend.config.SecurityConfig;
import com.minegolem.backend.security.JwtAuthFilter;
import com.minegolem.backend.security.JwtService;
import com.minegolem.backend.security.UserDetailsServiceImpl;
import com.minegolem.backend.security.ratelimit.RateLimitResult;
import com.minegolem.backend.security.ratelimit.RateLimiterService;
import com.minegolem.backend.security.ratelimit.RateLimitingFilter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(WebController.class)
@org.springframework.test.context.ContextConfiguration(classes = com.gymflow.app.BackendApplication.class)
@Import({SecurityConfig.class, RateLimitingFilter.class, JwtAuthFilter.class})
class WebControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private RateLimiterService rateLimiterService;

    @MockBean
    private JwtService jwtService;

    @MockBean
    private UserDetailsServiceImpl userDetailsService;

    @BeforeEach
    void setUp() {
        when(rateLimiterService.tryConsume(any(), anyString()))
                .thenReturn(new RateLimitResult(true, 30, 29, 0));
    }

    @Test
    void unauthenticatedUiRoutesRedirectToLogin() throws Exception {
        for (String path : new String[]{
                "/", "/dashboard", "/clients", "/clients/new", "/payments",
                "/subscriptions", "/reservations", "/accesses", "/emails",
                "/reports", "/activity", "/settings", "/unknown-page"
        }) {
            mockMvc.perform(get(path))
                    .andExpect(status().is3xxRedirection())
                    .andExpect(redirectedUrlPattern("**/login"));
        }
    }

    @Test
    void unauthenticatedApiRouteReturns401InsteadOfRedirect() throws Exception {
        mockMvc.perform(get("/api/users"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void publicUiRoutesAreAccessibleWithoutAuth() throws Exception {
        mockMvc.perform(get("/login")).andExpect(status().isOk());
        mockMvc.perform(get("/prenota")).andExpect(status().isOk());
        mockMvc.perform(get("/booking")).andExpect(status().isOk());
        mockMvc.perform(get("/public/reservations")).andExpect(status().isOk());
    }

    @Test
    @WithMockUser(username = "admin@gymflow.com", roles = "ADMIN")
    void authenticatedUserCanAccessProtectedUiRoutes() throws Exception {
        for (String path : new String[]{
                "/dashboard", "/clients", "/payments", "/subscriptions",
                "/reservations", "/accesses", "/emails", "/reports",
                "/activity", "/settings"
        }) {
            mockMvc.perform(get(path))
                    .andExpect(status().isOk());
        }
    }

    @Test
    @WithMockUser(username = "admin@gymflow.com", roles = "ADMIN")
    void logoutInvalidatesSessionAndRedirectsToLogin() throws Exception {
        mockMvc.perform(post("/logout").with(csrf()))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/login?logout=true"));
    }
}
