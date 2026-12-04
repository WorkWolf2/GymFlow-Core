package com.gymflow.app.core.staff;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RoleRepository extends JpaRepository<Role, Long> {
    Optional<Role> findByName(String name);

    List<Role> findByGymIdIsNullOrGymIdOrderByIsSystemDescNameAsc(UUID gymId);

    Optional<Role> findByIdAndGymId(Long id, UUID gymId);

    @Query("SELECT r FROM Role r WHERE r.id = :id AND (r.gym IS NULL OR r.gym.id = :gymId)")
    Optional<Role> findByIdAndGymIsNullOrGymId(@Param("id") Long id, @Param("gymId") UUID gymId);

    boolean existsByGymIsNullAndNameIgnoreCase(String name);

    boolean existsByGymIdAndNameIgnoreCase(UUID gymId, String name);

    boolean existsByGymIdAndNameIgnoreCaseAndIdNot(UUID gymId, String name, Long id);
}