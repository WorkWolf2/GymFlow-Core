package com.gymflow.app.platform.auth;

import com.gymflow.app.core.auth.JwtService;
import com.gymflow.app.core.auth.dto.LoginRequest;
import com.gymflow.app.platform.entity.PlatformAdmin;
import com.gymflow.app.platform.repository.PlatformAdminRepository;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.Map;

@RestController
@RequestMapping("/api/platform/auth")
@RequiredArgsConstructor
public class PlatformAuthController {

    private final PlatformAdminRepository platformAdminRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@Valid @RequestBody LoginRequest request) {
        String email = request.email() != null ? request.email().trim() : "";
        PlatformAdmin admin = platformAdminRepository.findByEmailIgnoreCaseAndActiveTrue(email)
            .orElse(null);

        if (admin == null || !passwordEncoder.matches(request.password(), admin.getPasswordHash())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("error", "Credenziali platform non valide"));
        }

        admin.setLastLoginAt(OffsetDateTime.now());
        platformAdminRepository.save(admin);

        String token = jwtService.generatePlatformToken(admin.getId(), admin.getEmail(), admin.getRole());
        return ResponseEntity.ok(Map.of(
            "accessToken", token,
            "expiresIn", jwtService.getExpirationMs(),
            "adminId", admin.getId(),
            "email", admin.getEmail(),
            "fullName", admin.getFullName(),
            "role", admin.getRole()
        ));
    }

    @GetMapping("/me")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    public ResponseEntity<Map<String, Object>> me(@AuthenticationPrincipal PlatformUserDetails principal) {
        return ResponseEntity.ok(Map.of(
            "adminId", principal.getAdminId(),
            "email", principal.getEmail(),
            "fullName", principal.getFullName(),
            "role", principal.getRoleName()
        ));
    }
}
