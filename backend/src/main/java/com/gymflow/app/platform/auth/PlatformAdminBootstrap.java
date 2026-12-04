package com.gymflow.app.platform.auth;

import com.gymflow.app.platform.entity.PlatformAdmin;
import com.gymflow.app.platform.repository.PlatformAdminRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Bootstraps an initial {@link PlatformAdmin} from environment variables
 * ({@code PLATFORM_ADMIN_EMAIL}, {@code PLATFORM_ADMIN_PASSWORD}) when the table is empty.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class PlatformAdminBootstrap implements ApplicationRunner {

    private final PlatformAdminRepository platformAdminRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${platform.bootstrap.email:}")
    private String bootstrapEmail;

    @Value("${platform.bootstrap.password:}")
    private String bootstrapPassword;

    @Value("${platform.bootstrap.full-name:Platform Owner}")
    private String bootstrapFullName;

    @Override
    public void run(ApplicationArguments args) {
        if (bootstrapEmail == null || bootstrapEmail.isBlank()
            || bootstrapPassword == null || bootstrapPassword.isBlank()) {
            return;
        }
        if (platformAdminRepository.count() > 0) {
            return;
        }
        platformAdminRepository.save(PlatformAdmin.builder()
            .email(bootstrapEmail.trim().toLowerCase())
            .passwordHash(passwordEncoder.encode(bootstrapPassword))
            .fullName(bootstrapFullName)
            .role("SUPERADMIN")
            .active(true)
            .build());
        log.info("Bootstrapped initial PlatformAdmin: {}", bootstrapEmail.trim().toLowerCase());
    }
}
