package com.gymflow.app.access.nfc;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gymflow.app.access.dto.AccessBridgeRequest;
import com.gymflow.app.access.dto.AccessBridgeResponse;
import com.gymflow.app.access.entity.GymDevice;
import com.gymflow.app.access.service.AccessService;
import com.gymflow.app.core.gym.Gym;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccessBridgeWebSocketHandlerTest {

    @Mock private AccessService accessService;
    @Mock private WebSocketSession session;
    @Mock private WebSocketSession session2;

    private AccessBridgeWebSocketHandler handler;

    @BeforeEach
    void setUp() {
        handler = new AccessBridgeWebSocketHandler(new ObjectMapper().findAndRegisterModules(), accessService);
    }

    @Test
    void register_rejectsInvalidApiKey() throws Exception {
        when(accessService.authenticateBridgeDevice("wrong-key")).thenReturn(Optional.empty());

        String msg = "{\"type\":\"REGISTER\",\"apiKey\":\"wrong-key\"}";
        handler.handleTextMessage(session, new TextMessage(msg));

        verify(session).close(argThat(status -> status.getCode() == CloseStatus.POLICY_VIOLATION.getCode()));
    }

    @Test
    void register_rejectsCrossTenantClaimedGymId() throws Exception {
        UUID realGymId = UUID.randomUUID();
        UUID otherGymId = UUID.randomUUID();
        GymDevice device = GymDevice.builder()
            .id(UUID.randomUUID())
            .gym(Gym.builder().id(realGymId).name("Gym A").build())
            .deviceName("Varco 1")
            .build();
        when(accessService.authenticateBridgeDevice("key-a")).thenReturn(Optional.of(device));

        String msg = String.format("{\"type\":\"REGISTER\",\"gymId\":\"%s\",\"apiKey\":\"key-a\"}", otherGymId);
        handler.handleTextMessage(session, new TextMessage(msg));

        verify(session).close(argThat(status -> status.getCode() == CloseStatus.POLICY_VIOLATION.getCode()));
    }

    @Test
    void scan_derivesGymIdFromAuthenticatedDevice() throws Exception {
        UUID gymId = UUID.randomUUID();
        GymDevice device = GymDevice.builder()
            .id(UUID.randomUUID())
            .gym(Gym.builder().id(gymId).name("Gym A").build())
            .deviceName("Varco Principale")
            .build();

        when(session.getId()).thenReturn("sess-1");
        when(accessService.authenticateBridgeDevice("good-key")).thenReturn(Optional.of(device));
        when(accessService.validateBridge(any(AccessBridgeRequest.class), eq(gymId))).thenReturn(
            new AccessBridgeResponse(
                UUID.randomUUID(), true, "OPEN", null, "OK", 3,
                UUID.randomUUID(), 1L, "Mario Rossi", "AABBCCDD", "Varco Principale", LocalDateTime.now()
            )
        );

        String regMsg = "{\"type\":\"REGISTER\",\"apiKey\":\"good-key\"}";
        handler.handleTextMessage(session, new TextMessage(regMsg));

        String scanMsg = "{\"type\":\"SCAN\",\"requestId\":\"req-1\",\"tagUid\":\"AABBCCDD\"}";
        handler.handleTextMessage(session, new TextMessage(scanMsg));

        verify(accessService).validateBridge(any(AccessBridgeRequest.class), eq(gymId));
    }

    @Test
    void sendOpenDoor_sendsToAllConnectedDevicesOfGym() throws Exception {
        UUID gymId = UUID.randomUUID();
        Gym gym = Gym.builder().id(gymId).name("Gym A").build();
        GymDevice dev1 = GymDevice.builder().id(UUID.randomUUID()).gym(gym).deviceName("Varco 1").build();
        GymDevice dev2 = GymDevice.builder().id(UUID.randomUUID()).gym(gym).deviceName("Varco 2").build();

        when(session.getId()).thenReturn("sess-1");
        when(session2.getId()).thenReturn("sess-2");
        when(session.isOpen()).thenReturn(true);
        when(session2.isOpen()).thenReturn(true);
        when(accessService.authenticateBridgeDevice("key-1")).thenReturn(Optional.of(dev1));
        when(accessService.authenticateBridgeDevice("key-2")).thenReturn(Optional.of(dev2));

        handler.handleTextMessage(session, new TextMessage("{\"type\":\"REGISTER\",\"apiKey\":\"key-1\"}"));
        handler.handleTextMessage(session2, new TextMessage("{\"type\":\"REGISTER\",\"apiKey\":\"key-2\"}"));

        boolean sent = handler.sendOpenDoor(gymId, 3, "manual-open-door");

        assertTrue(sent);
        verify(session, times(2)).sendMessage(any(TextMessage.class)); // REGISTERED + OPEN_DOOR
        verify(session2, times(2)).sendMessage(any(TextMessage.class)); // REGISTERED + OPEN_DOOR
    }
}
