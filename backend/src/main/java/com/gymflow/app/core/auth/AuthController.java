package com.gymflow.app.core.auth;


import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.auth.dto.LoginRequest;
import com.gymflow.app.core.auth.dto.AuthResponse;
import com.gymflow.app.core.staff.StaffUserRepository;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final StaffUserRepository staffUserRepository;

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        Authentication auth = authenticationManager.authenticate(
            new UsernamePasswordAuthenticationToken(request.email(), request.password())
        );

        StaffUserDetails userDetails = (StaffUserDetails) auth.getPrincipal();
        String normalizedEmail = request.email() != null ? request.email().trim() : "";

        // update last login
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
    public ResponseEntity<AuthResponse> refresh(@RequestHeader("Authorization") String bearerToken) {
        String token = bearerToken.substring(7);
        String email = jwtService.extractUsername(token);

        StaffUser staffUser = staffUserRepository.findByEmailIgnoreCaseAndActiveTrue(email)
            .orElseThrow();
        StaffUserDetails userDetails = new StaffUserDetails(staffUser);

        if (jwtService.isTokenValid(token, userDetails)) {
            String newAccess = jwtService.generateToken(userDetails);
            String newRefresh = jwtService.generateRefreshToken(userDetails);
            return ResponseEntity.ok(AuthResponse.of(newAccess, newRefresh, jwtService.getExpirationMs(), userDetails, staffUser.getFullName()));
        }
        return ResponseEntity.status(401).build();
    }
}
