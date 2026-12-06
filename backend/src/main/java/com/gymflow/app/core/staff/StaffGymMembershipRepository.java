package com.gymflow.app.core.staff;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface StaffGymMembershipRepository extends JpaRepository<StaffGymMembership, UUID> {

    @EntityGraph(attributePaths = {"gym", "role"})
    List<StaffGymMembership> findAllByStaffUser_IdAndActiveTrue(UUID staffUserId);

    @EntityGraph(attributePaths = {"staffUser", "gym", "role", "role.permissions"})
    Optional<StaffGymMembership> findByStaffUser_EmailIgnoreCaseAndGym_IdAndActiveTrue(String email, UUID gymId);

    @EntityGraph(attributePaths = {"staffUser", "gym", "role", "role.permissions"})
    Optional<StaffGymMembership> findByStaffUser_IdAndGym_IdAndActiveTrue(UUID staffUserId, UUID gymId);
}
