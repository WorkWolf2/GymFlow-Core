package com.gymflow.app.platform.service;

import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.platform.entity.SaasSubscription;
import com.gymflow.app.platform.entity.TenantPlan;
import com.gymflow.app.platform.repository.SaasSubscriptionRepository;
import com.gymflow.app.shared.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Enforces commercial plan quotas and feature flags from {@code tenant_plans} and {@code saas_subscriptions}.
 */
@Service
@RequiredArgsConstructor
public class EntitlementService {

    private final SaasSubscriptionRepository saasSubscriptionRepository;
    private final UserRepository userRepository;
    private final StaffUserRepository staffUserRepository;

    @Transactional(readOnly = true)
    public Optional<TenantPlan> resolveActivePlan(UUID gymId) {
        return saasSubscriptionRepository.findTopByGymIdOrderByCreatedAtDesc(gymId)
            .map(SaasSubscription::getPlan);
    }

    @Transactional(readOnly = true)
    public boolean isFeatureEnabled(UUID gymId, String featureKey) {
        return resolveActivePlan(gymId)
            .map(plan -> {
                Map<String, Object> features = plan.getFeatures();
                if (features == null || !features.containsKey(featureKey)) {
                    return true;
                }
                Object val = features.get(featureKey);
                return val instanceof Boolean b ? b : Boolean.parseBoolean(String.valueOf(val));
            })
            .orElse(true);
    }

    @Transactional(readOnly = true)
    public void requireFeature(UUID gymId, String featureKey) {
        if (!isFeatureEnabled(gymId, featureKey)) {
            throw new BusinessException("Funzionalità '" + featureKey + "' non inclusa nel piano corrente della palestra");
        }
    }

    @Transactional(readOnly = true)
    public void checkActiveMemberQuota(UUID gymId) {
        resolveActivePlan(gymId).ifPresent(plan -> {
            Integer max = plan.getMaxActiveMembers();
            if (max != null) {
                long current = userRepository.countByGymIdAndActiveTrueAndDeletedAtIsNull(gymId);
                if (current >= max) {
                    throw new BusinessException(
                        "Limite massimo di soci attivi raggiunto per il piano " + plan.getName() + " (" + max + ")"
                    );
                }
            }
        });
    }

    @Transactional(readOnly = true)
    public void checkStaffUserQuota(UUID gymId) {
        resolveActivePlan(gymId).ifPresent(plan -> {
            Integer max = plan.getMaxStaffUsers();
            if (max != null) {
                long current = staffUserRepository.findByGymId(gymId).stream()
                    .filter(s -> s.isActive())
                    .count();
                if (current >= max) {
                    throw new BusinessException(
                        "Limite massimo di operatori staff raggiunto per il piano " + plan.getName() + " (" + max + ")"
                    );
                }
            }
        });
    }
}
