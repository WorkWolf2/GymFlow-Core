package com.gymflow.app.access.nfc;


import com.gymflow.app.access.entity.Access;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.access.entity.DenialReason;
import com.gymflow.app.shared.service.RealtimeEventService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class NfcEventPublisher {

    private final SimpMessagingTemplate messagingTemplate;
    private final RealtimeEventService realtimeEventService;

    public record AccessEvent(
        String type,
        UUID accessId,
        UUID userId,
        Long clientCode,
        String userName,
        String avatarPath,
        String tagUid,
        boolean granted,
        DenialReason denialReason,
        LocalDateTime timestamp,
        String deviceId,
        Integer remainingEntries,
        String packageName
    ) {}

    public record UnknownTagEvent(
        String type,
        String tagUid,
        String deviceId,
        LocalDateTime timestamp
    ) {}

    public void publishAccessEvent(Access access, User user, String deviceId) {
        publishAccessEvent(access, user, deviceId, null, null);
    }

    public void publishAccessEvent(Access access, User user, String deviceId, Integer remainingEntries, String packageName) {
        AccessEvent event = new AccessEvent(
            "ACCESS_EVENT",
            access.getId(),
            user != null ? user.getId() : null,
            user != null ? user.getClientCode() : null,
            user != null ? user.getFullName() : "Unknown",
            user != null ? user.getAvatarPath() : null,
            access.getNfcTagUid(),
            access.isGranted(),
            access.getDenialReason(),
            access.getAccessTime(),
            deviceId,
            remainingEntries,
            packageName
        );

        if (access.getGym() != null) {
            UUID gymId = access.getGym().getId();
            messagingTemplate.convertAndSend("/topic/accesses/" + gymId, event);
            realtimeEventService.publish(gymId, "ACCESS", "CREATED", access.getId());
            realtimeEventService.publish(gymId, "DASHBOARD", "UPDATED", access.getId());
        }
        log.debug("Published access event: granted={} user={} remainingEntries={}", access.isGranted(),
            user != null ? user.getFullName() : "unknown", remainingEntries);
    }

    public void publishUnknownTag(UUID gymId, String tagUid, String deviceId) {
        if (gymId == null) {
            return;
        }
        UnknownTagEvent event = new UnknownTagEvent(
            "TAG_UNKNOWN",
            tagUid,
            deviceId,
            LocalDateTime.now()
        );
        messagingTemplate.convertAndSend("/topic/nfc/unknown-tag/" + gymId, event);
        log.info("Published unknown tag event: {} (gym={})", tagUid, gymId);
    }
}
