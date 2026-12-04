package com.gymflow.app.platform.repository;

import com.gymflow.app.platform.entity.SaasSubscription;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface SaasSubscriptionRepository extends JpaRepository<SaasSubscription, UUID> {

    Optional<SaasSubscription> findTopByGymIdOrderByCreatedAtDesc(UUID gymId);
}
