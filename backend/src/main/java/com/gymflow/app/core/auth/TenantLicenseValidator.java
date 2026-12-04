package com.gymflow.app.core.auth;

import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.platform.entity.SaasSubscription;
import com.gymflow.app.platform.repository.SaasSubscriptionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.Set;

/**
 * Validates that a tenant gym is active and holds a valid, non-expired SaaS subscription.
 */
@Service
@RequiredArgsConstructor
public class TenantLicenseValidator {

    private static final Set<String> ALLOWED_GYM_STATUSES = Set.of("ACTIVE", "ONBOARDING");

    private final SaasSubscriptionRepository saasSubscriptionRepository;

    public boolean isGymAndLicenseActive(Gym gym) {
        if (gym == null || !gym.isActive()) {
            return false;
        }
        String gymStatus = gym.getStatus();
        if (gymStatus != null && !ALLOWED_GYM_STATUSES.contains(gymStatus.toUpperCase())) {
            return false;
        }

        Optional<SaasSubscription> subOpt = saasSubscriptionRepository.findTopByGymIdOrderByCreatedAtDesc(gym.getId());
        if (subOpt.isEmpty()) {
            return true;
        }

        SaasSubscription sub = subOpt.get();
        String subStatus = sub.getStatus() != null ? sub.getStatus().toUpperCase() : "";
        OffsetDateTime now = OffsetDateTime.now();

        return switch (subStatus) {
            case "ACTIVE" -> sub.getCurrentPeriodEnd() == null || !sub.getCurrentPeriodEnd().isBefore(now);
            case "TRIAL" -> sub.getTrialEndsAt() == null || !sub.getTrialEndsAt().isBefore(now);
            default -> false;
        };
    }
}
