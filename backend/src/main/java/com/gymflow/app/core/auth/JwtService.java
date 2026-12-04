package com.gymflow.app.core.auth;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Date;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

@Service
@Slf4j
public class JwtService {

    private static final Set<String> INSECURE_DEFAULT_SECRETS = Set.of(
        "gymsaas-super-secret-key-change-in-production-minimum-256-bits",
        "change-me-in-production-minimum-256-bits-long-secret-key",
        "CHANGE_ME_RANDOM_256_BIT_JWT_SECRET_KEY"
    );

    @Autowired(required = false)
    private Environment environment;

    @Value("${jwt.secret:}")
    private String secret;

    @PostConstruct
    void initAndValidateSecret() {
        boolean isProd = environment != null && environment.acceptsProfiles(Profiles.of("prod"));

        if (secret != null && INSECURE_DEFAULT_SECRETS.contains(secret.trim())) {
            log.error("CRITICAL SECURITY ERROR: JWT_SECRET is set to a known insecure default value. Startup blocked.");
            throw new IllegalStateException("JWT_SECRET must not use the default placeholder value");
        }

        if (secret == null || secret.isBlank()) {
            if (isProd) {
                log.error("CRITICAL SECURITY ERROR: JWT_SECRET is missing in 'prod' profile. Startup blocked.");
                throw new IllegalStateException("JWT_SECRET must be explicitly configured when 'prod' profile is active");
            }
            byte[] randomBytes = new byte[32];
            new SecureRandom().nextBytes(randomBytes);
            secret = Base64.getEncoder().encodeToString(randomBytes);
            log.warn("JWT_SECRET not set; generated an ephemeral random 256-bit secret for this run. Set JWT_SECRET in production!");
            return;
        }

        if (isProd && secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            log.error("CRITICAL SECURITY ERROR: JWT_SECRET is shorter than 32 bytes (256 bits) in 'prod' profile. Startup blocked.");
            throw new IllegalStateException("JWT_SECRET must be at least 32 bytes (256 bits) in production");
        }
    }

    @Value("${jwt.expiration}")
    private long expirationMs;

    @Value("${jwt.refresh-expiration}")
    private long refreshExpirationMs;

    public long getExpirationMs() {
        return expirationMs;
    }

    public long getRefreshExpirationMs() {
        return refreshExpirationMs;
    }

    private SecretKey getKey() {
        return Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    public String generateToken(StaffUserDetails userDetails) {
        return buildToken(userDetails, expirationMs, false);
    }

    public String generateRefreshToken(StaffUserDetails userDetails) {
        return buildToken(userDetails, refreshExpirationMs, true);
    }

    private String buildToken(StaffUserDetails userDetails, long expiration, boolean isRefresh) {
        return Jwts.builder()
            .subject(userDetails.getUsername())
            .claim("userId", userDetails.getUserId().toString())
            .claim("gymId", userDetails.getGymId().toString())
            .claim("role", userDetails.getRoleName())
            .claim("tv", userDetails.getTokenVersion())
            .claim("scope", "TENANT")
            .claim("refresh", isRefresh)
            .issuedAt(new Date())
            .expiration(new Date(System.currentTimeMillis() + expiration))
            .signWith(getKey())
            .compact();
    }

    public String generatePlatformToken(UUID adminId, String email, String role) {
        return Jwts.builder()
            .subject(email)
            .claim("adminId", adminId.toString())
            .claim("role", role)
            .claim("scope", "PLATFORM")
            .claim("refresh", false)
            .issuedAt(new Date())
            .expiration(new Date(System.currentTimeMillis() + expirationMs))
            .signWith(getKey())
            .compact();
    }

    public String extractUsername(String token) {
        return extractClaim(token, Claims::getSubject);
    }

    public UUID extractGymId(String token) {
        String gymId = extractClaim(token, claims -> claims.get("gymId", String.class));
        return gymId != null ? UUID.fromString(gymId) : null;
    }

    public UUID extractUserId(String token) {
        String userId = extractClaim(token, claims -> claims.get("userId", String.class));
        return userId != null ? UUID.fromString(userId) : null;
    }

    public long extractTokenVersion(String token) {
        Number tv = extractClaim(token, claims -> claims.get("tv", Number.class));
        return tv != null ? tv.longValue() : 0L;
    }

    public boolean isPlatformToken(String token) {
        return "PLATFORM".equals(extractClaim(token, claims -> claims.get("scope", String.class)));
    }

    public boolean isTokenValid(String token, StaffUserDetails userDetails) {
        final String username = extractUsername(token);
        return username.equals(userDetails.getUsername()) && !isTokenExpired(token);
    }

    public boolean isAccessTokenValid(String token, StaffUserDetails userDetails) {
        return !isRefreshToken(token)
            && !isPlatformToken(token)
            && isTokenValid(token, userDetails)
            && extractTokenVersion(token) == userDetails.getTokenVersion();
    }

    public boolean isRefreshTokenValid(String token, StaffUserDetails userDetails) {
        return isRefreshToken(token)
            && !isPlatformToken(token)
            && isTokenValid(token, userDetails)
            && extractTokenVersion(token) == userDetails.getTokenVersion();
    }

    public boolean isRefreshToken(String token) {
        return Boolean.TRUE.equals(extractClaim(token, claims -> claims.get("refresh", Boolean.class)));
    }

    public boolean isTokenExpired(String token) {
        return extractExpiration(token).before(new Date());
    }

    private Date extractExpiration(String token) {
        return extractClaim(token, Claims::getExpiration);
    }

    public <T> T extractClaim(String token, Function<Claims, T> resolver) {
        final Claims claims = extractAllClaims(token);
        return resolver.apply(claims);
    }

    private Claims extractAllClaims(String token) {
        return Jwts.parser()
            .verifyWith(getKey())
            .build()
            .parseSignedClaims(token)
            .getPayload();
    }
}
