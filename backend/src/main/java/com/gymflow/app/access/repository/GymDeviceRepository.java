package com.gymflow.app.access.repository;

import com.gymflow.app.access.entity.GymDevice;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface GymDeviceRepository extends JpaRepository<GymDevice, UUID> {

    @EntityGraph(attributePaths = {"gym"})
    Optional<GymDevice> findByApiKeyHashAndActiveTrue(String apiKeyHash);

    List<GymDevice> findByGymIdOrderByCreatedAtDesc(UUID gymId);

    Optional<GymDevice> findByIdAndGymId(UUID id, UUID gymId);
}
