package com.gymflow.app.core.auth;

import com.gymflow.app.core.auth.dto.AuthResponse;
import com.gymflow.app.core.auth.dto.LoginRequest;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.staff.StaffGymMembership;
import com.gymflow.app.core.staff.StaffGymMembershipRepository;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import io.jsonwebtoken.JwtException;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final StaffUserRepository staffUserRepository;
    private StaffGymMembershipRepository membershipRepository;
    private TenantLicenseValidator tenantLicenseValidator;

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
        TenantLicenseValidator tenantLicenseValidator
    ) {
        this(authenticationManager, jwtService, staffUserRepository);
        this.membershipRepository = membershipRepository;
        this.tenantLicenseValidator = tenantLicenseValidator;
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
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

        return ResponseEntity.ok(AuthResponse.of(accessToken, refreshToken, jwtService.getExpirationMs(), userDetails, fullName));
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(
        @RequestHeader(value = "Authorization", required = false) String bearerToken
    ) {
        if (bearerToken == null || !bearerToken.startsWith("Bearer ") || bearerToken.length() <= 7) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        String token = bearerToken.substring(7).trim();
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
                return ResponseEntity.ok(AuthResponse.of(newAccess, newRefresh, jwtService.getExpirationMs(), userDetails, staffUser.getFullName()));
            }
        } catch (JwtException | IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
    }

    @GetMapping("/gyms")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<Map<String, Object>>> listMyGyms(@AuthenticationPrincipal StaffUserDetails principal) {
        if (membershipRepository == null) {
            return ResponseEntity.ok(List.of());
        }
        List<Map<String, Object>> gyms = membershipRepository
            .findAllByStaffUser_IdAndActiveTrue(principal.getUserId())
            .stream()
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
        return ResponseEntity.ok(gyms);
    }

    @PostMapping("/switch-gym/{gymId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<AuthResponse> switchGym(
        @AuthenticationPrincipal StaffUserDetails principal,
        @PathVariable UUID gymId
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
        return ResponseEntity.ok(AuthResponse.of(accessToken, refreshToken, jwtService.getExpirationMs(), switched, staffUser.getFullName()));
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
