package com.gymflow.app.core.staff;


import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.List;
import java.util.UUID;

@Repository
public interface StaffUserRepository extends JpaRepository<StaffUser, UUID> {
    Optional<StaffUser> findByEmailAndActiveTrue(String email);
    Optional<StaffUser> findByEmailIgnoreCaseAndActiveTrue(String email);
    boolean existsByEmail(String email);
    boolean existsByEmailIgnoreCase(String email);
    List<StaffUser> findByGymId(UUID gymId);
    List<StaffUser> findByGymIdOrderByFirstNameAscLastNameAsc(UUID gymId);
    long countByRoleIdAndGymId(Long roleId, UUID gymId);
    long countByGymIdAndRoleNameAndActiveTrue(UUID gymId, String roleName);
}
