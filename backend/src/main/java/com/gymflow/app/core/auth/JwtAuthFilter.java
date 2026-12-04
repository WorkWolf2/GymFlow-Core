package com.gymflow.app.core.auth;

import com.gymflow.app.platform.auth.PlatformUserDetails;
import com.gymflow.app.platform.repository.PlatformAdminRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final UserDetailsServiceImpl userDetailsService;

    @Autowired(required = false)
    private PlatformAdminRepository platformAdminRepository;

    /** Nome del cookie JWT usato per autenticare le rotte UI Thymeleaf */
    public static final String JWT_COOKIE_NAME = "gf_access";

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request,
                                    @NonNull HttpServletResponse response,
                                    @NonNull FilterChain filterChain) throws ServletException, IOException {

        String jwt = extractToken(request);

        if (jwt != null && !jwt.isBlank()) {
            try {
                if (jwtService.isRefreshToken(jwt)) {
                    log.warn("Rejected refresh token used as access token on {}", request.getRequestURI());
                    filterChain.doFilter(request, response);
                    return;
                }

                String email = jwtService.extractUsername(jwt);
                if (email != null && SecurityContextHolder.getContext().getAuthentication() == null) {
                    if (jwtService.isPlatformToken(jwt) && platformAdminRepository != null) {
                        platformAdminRepository.findByEmailIgnoreCaseAndActiveTrue(email.trim())
                            .filter(admin -> !jwtService.isTokenExpired(jwt))
                            .map(PlatformUserDetails::new)
                            .ifPresent(platformDetails -> {
                                UsernamePasswordAuthenticationToken authToken =
                                    new UsernamePasswordAuthenticationToken(
                                        platformDetails, null, platformDetails.getAuthorities()
                                    );
                                authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                                SecurityContextHolder.getContext().setAuthentication(authToken);
                            });
                    } else {
                        UUID gymId = jwtService.extractGymId(jwt);
                        StaffUserDetails userDetails = userDetailsService.loadUserByEmailAndGymId(email, gymId);

                        if (userDetails.isEnabled() && jwtService.isAccessTokenValid(jwt, userDetails)) {
                            UsernamePasswordAuthenticationToken authToken =
                                new UsernamePasswordAuthenticationToken(
                                    userDetails,
                                    null,
                                    userDetails.getAuthorities()
                                );
                            authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                            SecurityContextHolder.getContext().setAuthentication(authToken);
                        }
                    }
                }
            } catch (Exception e) {
                log.warn("JWT validation failed for path {}: {}", request.getRequestURI(), e.getMessage());
            }
        }

        filterChain.doFilter(request, response);
    }

    /**
     * Estrae il JWT token nell'ordine di priorità:
     * 1. Authorization: Bearer <token>  (chiamate API con header esplicito)
     * 2. Cookie gf_access               (navigazione browser su rotte UI Thymeleaf)
     * 3. Query param ?token=            (compat. legacy / download link)
     */
    private String extractToken(HttpServletRequest request) {
        // 1. Header Authorization
        String authHeader = request.getHeader("Authorization");
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            return authHeader.substring(7);
        }

        // 2. Cookie JWT per le rotte UI
        if (request.getCookies() != null) {
            for (Cookie cookie : request.getCookies()) {
                if (JWT_COOKIE_NAME.equals(cookie.getName())) {
                    String value = cookie.getValue();
                    return (value != null && !value.isBlank()) ? value : null;
                }
            }
        }

        // 3. Query parameter (legacy / file download)
        String tokenParam = request.getParameter("token");
        if (tokenParam != null && !tokenParam.isBlank()) {
            return tokenParam.trim();
        }

        return null;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getServletPath();
        // Salta solo risorse statiche e il processo di login (per evitare loop)
        return path.startsWith("/css")
                || path.startsWith("/js")
                || path.startsWith("/images")
                || path.equals("/favicon.png")
                || path.equals("/favicon.ico")
                || path.startsWith("/api/auth/login")
                || path.startsWith("/login");
    }
}
