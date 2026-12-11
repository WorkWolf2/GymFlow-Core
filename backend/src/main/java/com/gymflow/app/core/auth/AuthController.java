package com.gymflow.app.core.auth;

import com.gymflow.app.core.auth.dto.AuthResponse;
import com.gymflow.app.core.auth.dto.LoginRequest;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.StaffGymMembership;
import com.gymflow.app.core.staff.StaffGymMembershipRepository;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.platform.entity.TenantPlan;
import com.gymflow.app.platform.service.EntitlementService;
import com.gymflow.app.shared.exception.BusinessException;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public static final String REFRESH_COOKIE_NAME = "gf_refresh";

    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final StaffUserRepository staffUserRepository;
    private StaffGymMembershipRepository membershipRepository;
    private TenantLicenseValidator tenantLicenseValidator;
    private GymRepository gymRepository;

    @Autowired(required = false)
    private EntitlementService entitlementService;

    @Autowired(required = false)
    private PasswordEncoder passwordEncoder;

    public record ChangePasswordRequest(
        @NotBlank(message = "La nuova password è obbligatoria")
        @Size(min = 8, max = 128, message = "La password deve avere almeno 8 caratteri")
        String newPassword
    ) {}

    public AuthController(
        AuthenticationManager authenticationManager,
        JwtService jwtService,
        StaffUserRepository staffUserRepository
    ) {
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.staffUserRepository = staffUserRepository;
    }

    @Autowired
    public AuthController(
        AuthenticationManager authenticationManager,
        JwtService jwtService,
        StaffUserRepository staffUserRepository,
        StaffGymMembershipRepository membershipRepository,
        TenantLicenseValidator tenantLicenseValidator,
        GymRepository gymRepository
    ) {
        this(authenticationManager, jwtService, staffUserRepository);
        this.membershipRepository = membershipRepository;
        this.tenantLicenseValidator = tenantLicenseValidator;
        this.gymRepository = gymRepository;
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(
        @Valid @RequestBody LoginRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        Authentication auth = authenticationManager.authenticate(
            new UsernamePasswordAuthenticationToken(request.email(), request.password())
        );

        StaffUserDetails userDetails = (StaffUserDetails) auth.getPrincipal();
        String normalizedEmail = request.email() != null ? request.email().trim() : "";

        staffUserRepository.findByEmailIgnoreCaseAndActiveTrue(normalizedEmail)
            .ifPresent(u -> {
                u.setLastLoginAt(LocalDateTime.now());
                staffUserRepository.save(u);
            });

        String accessToken = jwtService.generateToken(userDetails);
        String refreshToken = jwtService.generateRefreshToken(userDetails);

        String fullName = staffUserRepository.findByEmailIgnoreCaseAndActiveTrue(normalizedEmail)
            .map(StaffUser::getFullName).orElse("");

        writeAuthCookies(httpRequest, httpResponse, accessToken, refreshToken);
        return ResponseEntity.ok(AuthResponse.of(accessToken, refreshToken, jwtService.getExpirationMs(), userDetails, fullName));
    }

    @PostMapping("/refresh")
    @Transactional(readOnly = true)
    public ResponseEntity<AuthResponse> refresh(
        @RequestHeader(value = "Authorization", required = false) String bearerToken,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        String token = extractRefreshToken(bearerToken, httpRequest);
        if (token == null || token.isBlank()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        try {
            if (!jwtService.isRefreshToken(token) || jwtService.isPlatformToken(token)) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
            }

            String email = jwtService.extractUsername(token);
            UUID gymId = jwtService.extractGymId(token);
            StaffUser staffUser = staffUserRepository.findByEmailIgnoreCaseAndActiveTrue(email)
                .orElse(null);
            if (staffUser == null) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
            }

            StaffUserDetails userDetails = buildDetailsForGym(staffUser, gymId);
            if (userDetails != null && userDetails.isEnabled() && jwtService.isRefreshTokenValid(token, userDetails)) {
                String newAccess = jwtService.generateToken(userDetails);
                String newRefresh = jwtService.generateRefreshToken(userDetails);
                writeAuthCookies(httpRequest, httpResponse, newAccess, newRefresh);
                return ResponseEntity.ok(AuthResponse.of(newAccess, newRefresh, jwtService.getExpirationMs(), userDetails, staffUser.getFullName()));
            }
        } catch (JwtException | IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        boolean secure = isSecureRequest(httpRequest);
        httpResponse.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(JwtAuthFilter.JWT_COOKIE_NAME, "")
            .httpOnly(true).secure(secure).sameSite("Lax").path("/").maxAge(0).build().toString());
        httpResponse.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(REFRESH_COOKIE_NAME, "")
            .httpOnly(true).secure(secure).sameSite("Strict").path("/api/auth/refresh").maxAge(0).build().toString());
        return ResponseEntity.ok().build();
    }

    @GetMapping("/me")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> me(@AuthenticationPrincipal StaffUserDetails principal) {
        Gym currentGym = gymRepository != null
            ? gymRepository.findById(principal.getGymId()).orElse(null)
            : null;
        String fullName = staffUserRepository.findByEmailIgnoreCaseAndActiveTrue(principal.getEmail())
            .map(StaffUser::getFullName)
            .orElse(principal.getEmail());

        List<String> permissions = principal.getAuthorities().stream()
            .map(GrantedAuthority::getAuthority)
            .toList();

        List<Map<String, Object>> gyms = listGymsForUser(principal.getUserId());

        TenantPlan activePlan = entitlementService != null
            ? entitlementService.resolveActivePlan(principal.getGymId()).orElse(null)
            : null;
        Map<String, Object> planFeatures = activePlan != null && activePlan.getFeatures() != null
            ? activePlan.getFeatures()
            : Map.of();

        boolean pinRequired = false;
        if (currentGym != null && currentGym.getSettings() != null) {
            Map<String, Object> settings = currentGym.getSettings();
            boolean pinEnabled = Boolean.TRUE.equals(settings.get("pinEnabled"));
            Object pinCode = settings.get("pinCode");
            pinRequired = pinEnabled && pinCode != null && !pinCode.toString().isBlank();
        }

        return ResponseEntity.ok(Map.ofEntries(
            Map.entry("userId", principal.getUserId()),
            Map.entry("gymId", principal.getGymId()),
            Map.entry("gymName", currentGym != null ? currentGym.getName() : "GymFlow"),
            Map.entry("gymSlug", currentGym != null && currentGym.getSlug() != null ? currentGym.getSlug() : ""),
            Map.entry("email", principal.getEmail()),
            Map.entry("fullName", fullName),
            Map.entry("role", principal.getRoleName()),
            Map.entry("permissions", permissions),
            Map.entry("gyms", gyms),
            Map.entry("planCode", activePlan != null ? activePlan.getCode() : "BASE"),
            Map.entry("planName", activePlan != null ? activePlan.getName() : "Base"),
            Map.entry("planFeatures", planFeatures),
            Map.entry("licenseValid", principal.isLicenseValid()),
            Map.entry("mustChangePassword", principal.isMustChangePassword()),
            Map.entry("pinRequired", pinRequired)
        ));
    }

    @PostMapping("/change-password")
    @PreAuthorize("isAuthenticated()")
    @Transactional
    public ResponseEntity<AuthResponse> changePassword(
        @AuthenticationPrincipal StaffUserDetails principal,
        @Valid @RequestBody ChangePasswordRequest request,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        if (passwordEncoder == null) {
            throw new IllegalStateException("PasswordEncoder non disponibile");
        }
        StaffUser staffUser = staffUserRepository.findById(principal.getUserId())
            .filter(StaffUser::isActive)
            .orElseThrow(() -> new BusinessException("Utente non trovato o disattivato"));

        String rawNew = request.newPassword();
        if (passwordEncoder.matches(rawNew, staffUser.getPasswordHash())) {
            throw new BusinessException("La nuova password deve essere diversa da quella attuale");
        }

        staffUser.setPasswordHash(passwordEncoder.encode(rawNew));
        staffUser.setMustChangePassword(false);
        staffUser.setTokenVersion(staffUser.getTokenVersion() + 1);
        staffUserRepository.save(staffUser);

        StaffUserDetails updatedDetails = buildDetailsForGym(staffUser, principal.getGymId());
        if (updatedDetails == null) {
            updatedDetails = new StaffUserDetails(staffUser);
        }
        String newAccess = jwtService.generateToken(updatedDetails);
        String newRefresh = jwtService.generateRefreshToken(updatedDetails);
        writeAuthCookies(httpRequest, httpResponse, newAccess, newRefresh);

        return ResponseEntity.ok(
            AuthResponse.of(newAccess, newRefresh, jwtService.getExpirationMs(), updatedDetails, staffUser.getFullName())
        );
    }

    @GetMapping("/gyms")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<Map<String, Object>>> listMyGyms(@AuthenticationPrincipal StaffUserDetails principal) {
        return ResponseEntity.ok(listGymsForUser(principal.getUserId()));
    }

    @PostMapping("/switch-gym/{gymId}")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<AuthResponse> switchGym(
        @AuthenticationPrincipal StaffUserDetails principal,
        @PathVariable UUID gymId,
        HttpServletRequest httpRequest,
        HttpServletResponse httpResponse
    ) {
        if (membershipRepository == null) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        StaffGymMembership membership = membershipRepository
            .findByStaffUser_IdAndGym_IdAndActiveTrue(principal.getUserId(), gymId)
            .orElse(null);
        if (membership == null) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        StaffUser staffUser = membership.getStaffUser();
        boolean licenseValid = tenantLicenseValidator == null
            || tenantLicenseValidator.isGymAndLicenseActive(membership.getGym());
        StaffUserDetails switched = new StaffUserDetails(staffUser, membership.getGym(), membership.getRole(), licenseValid);
        if (!switched.isEnabled()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        String accessToken = jwtService.generateToken(switched);
        String refreshToken = jwtService.generateRefreshToken(switched);
        writeAuthCookies(httpRequest, httpResponse, accessToken, refreshToken);
        return ResponseEntity.ok(AuthResponse.of(accessToken, refreshToken, jwtService.getExpirationMs(), switched, staffUser.getFullName()));
    }

    private List<Map<String, Object>> listGymsForUser(UUID userId) {
        if (membershipRepository == null) {
            return List.of();
        }
        return membershipRepository.findAllByStaffUser_IdAndActiveTrue(userId).stream()
            .map(m -> {
                Gym g = m.getGym();
                boolean valid = tenantLicenseValidator == null || tenantLicenseValidator.isGymAndLicenseActive(g);
                return Map.<String, Object>of(
                    "gymId", g.getId(),
                    "name", g.getName(),
                    "slug", g.getSlug() != null ? g.getSlug() : "",
                    "role", m.getRole().getName(),
                    "active", valid,
                    "isDefault", m.isDefault()
                );
            })
            .toList();
    }

    private String extractRefreshToken(String bearerToken, HttpServletRequest request) {
        if (bearerToken != null && bearerToken.startsWith("Bearer ") && bearerToken.length() > 7) {
            return bearerToken.substring(7).trim();
        }
        if (request != null && request.getCookies() != null) {
            for (Cookie cookie : request.getCookies()) {
                if (REFRESH_COOKIE_NAME.equals(cookie.getName()) && cookie.getValue() != null && !cookie.getValue().isBlank()) {
                    return cookie.getValue().trim();
                }
            }
        }
        return null;
    }

    private void writeAuthCookies(
        HttpServletRequest request,
        HttpServletResponse response,
        String accessToken,
        String refreshToken
    ) {
        if (response == null) {
            return;
        }
        boolean secure = isSecureRequest(request);
        ResponseCookie accessCookie = ResponseCookie.from(JwtAuthFilter.JWT_COOKIE_NAME, accessToken)
            .httpOnly(true)
            .secure(secure)
            .sameSite("Lax")
            .path("/")
            .maxAge(Duration.ofMillis(jwtService.getExpirationMs()))
            .build();
        ResponseCookie refreshCookie = ResponseCookie.from(REFRESH_COOKIE_NAME, refreshToken)
            .httpOnly(true)
            .secure(secure)
            .sameSite("Strict")
            .path("/api/auth/refresh")
            .maxAge(Duration.ofMillis(jwtService.getRefreshExpirationMs()))
            .build();
        response.addHeader(HttpHeaders.SET_COOKIE, accessCookie.toString());
        response.addHeader(HttpHeaders.SET_COOKIE, refreshCookie.toString());
    }

    private boolean isSecureRequest(HttpServletRequest request) {
        if (request == null) {
            return false;
        }
        if (request.isSecure()) {
            return true;
        }
        String forwardedProto = request.getHeader("X-Forwarded-Proto");
        return "https".equalsIgnoreCase(forwardedProto);
    }

    private StaffUserDetails buildDetailsForGym(StaffUser staffUser, UUID gymId) {
        Gym targetGym = staffUser.getGym();
        var targetRole = staffUser.getRole();

        if (gymId != null && membershipRepository != null) {
            StaffGymMembership membership = membershipRepository
                .findByStaffUser_IdAndGym_IdAndActiveTrue(staffUser.getId(), gymId)
                .orElse(null);
            if (membership != null) {
                targetGym = membership.getGym();
                targetRole = membership.getRole();
            } else if (!targetGym.getId().equals(gymId)) {
                return null;
            }
        }

        boolean licenseValid = tenantLicenseValidator == null || tenantLicenseValidator.isGymAndLicenseActive(targetGym);
        return new StaffUserDetails(staffUser, targetGym, targetRole, licenseValid);
    }
}
