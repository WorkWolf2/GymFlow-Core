package com.minegolem.backend.service;


import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.minegolem.backend.domain.entity.NfcTag;
import com.minegolem.backend.domain.entity.User;
import com.minegolem.backend.exception.BusinessException;
import com.minegolem.backend.exception.ResourceNotFoundException;
import com.gymflow.app.core.gym.GymRepository;
import com.minegolem.backend.repository.NfcTagRepository;
import com.minegolem.backend.repository.UserRepository;
import com.gymflow.app.core.auth.StaffUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class NfcService {

    private final NfcTagRepository nfcTagRepository;
    private final UserRepository userRepository;
    private final GymRepository gymRepository;
    private final AuditService auditService;

    @Transactional
    public NfcTag assignTag(String tagUid, UUID userId) {
        UUID gymId = currentGymId();

        // deactivate existing tags on this user
        nfcTagRepository.findAllByUserIdAndActiveTrue(userId).forEach(existing -> {
            existing.setActive(false);
            nfcTagRepository.save(existing);
        });

        User user = userRepository.findByIdAndGymIdAndDeletedAtIsNull(userId, gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("User", userId));

        Gym gym = gymRepository.findById(gymId).orElseThrow();

        NfcTag tag = nfcTagRepository.findByTagUidAndActiveTrue(tagUid)
            .orElseGet(() -> NfcTag.builder()
                .gym(gym)
                .tagUid(tagUid.toUpperCase())
                .build());

        if (tag.getUser() != null && !tag.getUser().getId().equals(userId)) {
            throw new BusinessException("Tag already assigned to another user");
        }

        tag.setUser(user);
        tag.setAssignedAt(LocalDateTime.now());
        tag.setActive(true);
        tag.setGym(gym);

        NfcTag saved = nfcTagRepository.save(tag);
        auditService.log("NFC_TAG_ASSIGNED", "NfcTag", tagUid);
        return saved;
    }

    @Transactional
    public UUID unassignTag(String tagUid) {
        NfcTag tag = nfcTagRepository.findByTagUidAndActiveTrue(tagUid)
            .orElseThrow(() -> ResourceNotFoundException.of("NfcTag", tagUid));
        UUID userId = tag.getUser() != null ? tag.getUser().getId() : null;
        tag.setUser(null);
        tag.setAssignedAt(null);
        nfcTagRepository.save(tag);
        auditService.log("NFC_TAG_UNASSIGNED", "NfcTag", tagUid);
        return userId;
    }

    @Transactional
    public void unassignUserTag(UUID userId) {
        List<NfcTag> tags = nfcTagRepository.findAllByUserIdAndActiveTrue(userId);
        for (NfcTag tag : tags) {
            tag.setUser(null);
            tag.setAssignedAt(null);
            nfcTagRepository.save(tag);
            auditService.log("NFC_TAG_UNASSIGNED", "NfcTag", tag.getTagUid());
        }
    }

    @Transactional
    public void deactivateTag(String tagUid) {
        NfcTag tag = nfcTagRepository.findByTagUidAndActiveTrue(tagUid)
            .orElseThrow(() -> ResourceNotFoundException.of("NfcTag", tagUid));
        tag.setActive(false);
        nfcTagRepository.save(tag);
        auditService.log("NFC_TAG_DEACTIVATED", "NfcTag", tagUid);
    }

    @Transactional(readOnly = true)
    public List<NfcTag> listUnassigned() {
        return nfcTagRepository.findByGymIdAndUserIsNullAndActiveTrue(currentGymId());
    }

    private UUID currentGymId() {
        StaffUserDetails d = (StaffUserDetails)
            SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return d.getGymId();
    }
}
