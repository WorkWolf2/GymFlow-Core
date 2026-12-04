package com.gymflow.app.access.nfc;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gymflow.app.access.dto.AccessBridgeRequest;
import com.gymflow.app.access.dto.AccessBridgeResponse;
import com.gymflow.app.access.service.AccessService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccessBridgeWebSocketHandlerTest {

    @Mock private AccessService accessService;
    @Mock private WebSocketSession session;

    private AccessBridgeWebSocketHandler handler;

    @BeforeEach
    void setUp() {
        handler = new AccessBridgeWebSocketHandler(new ObjectMapper().findAndRegisterModules(), accessService);
    }

    @Test
    void register_rejectsInvalidApiKeyForGym() throws Exception {
        UUID gymId = UUID.randomUUID();
        when(accessService.isValidBridgeApiKey(gymId, "wrong-key")).thenReturn(false);

        String msg = String.format("{\"type\":\"REGISTER\",\"gymId\":\"%s\",\"apiKey\":\"wrong-key\"}", gymId);
        handler.handleTextMessage(session, new TextMessage(msg));

        verify(session).close(argThat(status -> status.getCode() == CloseStatus.POLICY_VIOLATION.getCode()));
    }

    @Test
    void scan_passesSessionGymIdToValidateBridge() throws Exception {
        UUID gymId = UUID.randomUUID();
        when(session.getId()).thenReturn("sess-1");
        when(accessService.isValidBridgeApiKey(gymId, "good-key")).thenReturn(true);
        when(accessService.validateBridge(any(AccessBridgeRequest.class), eq(gymId))).thenReturn(
            new AccessBridgeResponse(
                UUID.randomUUID(), true, "OPEN", null, "OK", 3,
                UUID.randomUUID(), 1L, "Mario Rossi", "AABBCCDD", "dev-1", LocalDateTime.now()
            )
        );

        String regMsg = String.format("{\"type\":\"REGISTER\",\"gymId\":\"%s\",\"apiKey\":\"good-key\"}", gymId);
        handler.handleTextMessage(session, new TextMessage(regMsg));

        String scanMsg = "{\"type\":\"SCAN\",\"requestId\":\"req-1\",\"tagUid\":\"AABBCCDD\",\"deviceId\":\"dev-1\"}";
        handler.handleTextMessage(session, new TextMessage(scanMsg));

        verify(accessService).validateBridge(any(AccessBridgeRequest.class), eq(gymId));
    }
}
