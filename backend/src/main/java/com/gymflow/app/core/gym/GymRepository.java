package com.gymflow.app.core.gym;


import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface GymRepository extends JpaRepository<Gym, UUID> {
    boolean existsByEmail(String email);
    Optional<Gym> findBySlugIgnoreCase(String slug);
    Optional<Gym> findByCustomDomainIgnoreCase(String customDomain);
}
