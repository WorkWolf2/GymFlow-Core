package com.gymflow.app.platform.repository;

import com.gymflow.app.platform.entity.TenantPlan;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface TenantPlanRepository extends JpaRepository<TenantPlan, UUID> {
    Optional<TenantPlan> findByCodeIgnoreCase(String code);
}
