package com.gymflow.app.core.auth;

import com.gymflow.app.core.auth.ratelimit.RateLimitingFilter;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.DefaultSecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.filter.CorsFilter;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SecurityConfigTest {

    @Mock
    private RateLimitingFilter rateLimitingFilter;

    @Mock
    private JwtAuthFilter jwtAuthFilter;

    @Mock
    private UserDetailsServiceImpl userDetailsService;

    @Mock
    private Environment environment;

    @Test
    void testSecurityFilterChainBuildsSuccessfully() throws Exception {
        SecurityConfig config = new SecurityConfig(rateLimitingFilter, jwtAuthFilter, userDetailsService, environment);

        HttpSecurity apiHttp = mock(HttpSecurity.class);
        when(apiHttp.securityMatcher(any(String[].class))).thenReturn(apiHttp);
        when(apiHttp.csrf(any())).thenReturn(apiHttp);
        when(apiHttp.cors(any())).thenReturn(apiHttp);
        when(apiHttp.headers(any())).thenReturn(apiHttp);
        when(apiHttp.sessionManagement(any())).thenReturn(apiHttp);
        when(apiHttp.exceptionHandling(any())).thenReturn(apiHttp);
        when(apiHttp.authorizeHttpRequests(any())).thenReturn(apiHttp);
        when(apiHttp.authenticationProvider(any())).thenReturn(apiHttp);
        when(apiHttp.addFilterAfter(any(), any())).thenReturn(apiHttp);
        when(apiHttp.addFilterBefore(any(), any())).thenReturn(apiHttp);
        when(apiHttp.build()).thenReturn(mock(DefaultSecurityFilterChain.class));

        assertDoesNotThrow(() -> config.apiSecurityFilterChain(apiHttp));

        verify(apiHttp).addFilterAfter(rateLimitingFilter, CorsFilter.class);
        verify(apiHttp).addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        HttpSecurity uiHttp = mock(HttpSecurity.class);
        when(uiHttp.csrf(any())).thenReturn(uiHttp);
        when(uiHttp.cors(any())).thenReturn(uiHttp);
        when(uiHttp.headers(any())).thenReturn(uiHttp);
        when(uiHttp.sessionManagement(any())).thenReturn(uiHttp);
        when(uiHttp.authorizeHttpRequests(any())).thenReturn(uiHttp);
        when(uiHttp.formLogin(any())).thenReturn(uiHttp);
        when(uiHttp.logout(any())).thenReturn(uiHttp);
        when(uiHttp.authenticationProvider(any())).thenReturn(uiHttp);
        when(uiHttp.addFilterAfter(any(), any())).thenReturn(uiHttp);
        when(uiHttp.addFilterBefore(any(), any())).thenReturn(uiHttp);
        when(uiHttp.build()).thenReturn(mock(DefaultSecurityFilterChain.class));

        assertDoesNotThrow(() -> config.securityFilterChain(uiHttp));

        verify(uiHttp).formLogin(any());
        verify(uiHttp).logout(any());
        verify(uiHttp).addFilterAfter(rateLimitingFilter, CorsFilter.class);
        verify(uiHttp).addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
    }

    @Test
    void validateProductionCorsRejectsWildcardInProd() {
        when(environment.acceptsProfiles(any(Profiles.class))).thenReturn(true);
        SecurityConfig config = new SecurityConfig(rateLimitingFilter, jwtAuthFilter, userDetailsService, environment);
        ReflectionTestUtils.setField(config, "allowedOrigins", "*");

        assertThrows(IllegalStateException.class, config::validateProductionCors);
    }

    @Test
    void validateProductionCorsAllowsExplicitOriginInProd() {
        when(environment.acceptsProfiles(any(Profiles.class))).thenReturn(true);
        SecurityConfig config = new SecurityConfig(rateLimitingFilter, jwtAuthFilter, userDetailsService, environment);
        ReflectionTestUtils.setField(config, "allowedOrigins", "https://palestra.example");

        assertDoesNotThrow(config::validateProductionCors);
    }

    @Test
    void validateProductionCorsAllowsWildcardOutsideProd() {
        when(environment.acceptsProfiles(any(Profiles.class))).thenReturn(false);
        SecurityConfig config = new SecurityConfig(rateLimitingFilter, jwtAuthFilter, userDetailsService, environment);
        ReflectionTestUtils.setField(config, "allowedOrigins", "*");

        assertDoesNotThrow(config::validateProductionCors);
    }
}
