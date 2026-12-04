package com.gymflow.app.access.repository;


import com.gymflow.app.access.entity.NfcTag;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface NfcTagRepository extends JpaRepository<NfcTag, UUID> {
    Optional<NfcTag> findByTagUid(String tagUid);

    Optional<NfcTag> findByTagUidAndGymId(String tagUid, UUID gymId);

    @EntityGraph(attributePaths = {"user", "gym"})
    Optional<NfcTag> findByTagUidAndActiveTrue(String tagUid);

    @EntityGraph(attributePaths = {"user", "gym"})
    Optional<NfcTag> findByTagUidAndGymIdAndActiveTrue(String tagUid, UUID gymId);

    Optional<NfcTag> findFirstByUserIdAndActiveTrueOrderByCreatedAtDesc(UUID userId);

    List<NfcTag> findAllByUserIdAndActiveTrue(UUID userId);

    List<NfcTag> findAllByUserIdAndGymIdAndActiveTrue(UUID userId, UUID gymId);

    List<NfcTag> findAllByUserIdAndGymId(UUID userId, UUID gymId);

    default Optional<NfcTag> findByUserIdAndActiveTrue(UUID userId) {
        return findFirstByUserIdAndActiveTrueOrderByCreatedAtDesc(userId);
    }

    List<NfcTag> findByGymIdAndUserIsNullAndActiveTrue(UUID gymId);
    @EntityGraph(attributePaths = {"user"})
    List<NfcTag> findByGymIdAndActiveTrue(UUID gymId);
    boolean existsByTagUid(String tagUid);
}
