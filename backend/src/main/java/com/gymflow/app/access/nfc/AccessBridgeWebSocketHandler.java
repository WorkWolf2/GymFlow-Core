package com.gymflow.app.access.nfc;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.gymflow.app.access.dto.AccessBridgeRequest;
import com.gymflow.app.access.dto.AccessBridgeResponse;
import com.gymflow.app.access.entity.GymDevice;
import com.gymflow.app.access.service.AccessService;
import com.gymflow.app.shared.tenant.TenantContext;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Raw WebSocket endpoint used only by the local access bridge. The bridge starts
 * the outbound connection; the VPS never needs to reach the local network.
 */
@Component
@Slf4j
public class AccessBridgeWebSocketHandler extends TextWebSocketHandler {

    private final ObjectMapper objectMapper;
    private final AccessService accessService;

    public AccessBridgeWebSocketHandler(ObjectMapper objectMapper, @Lazy AccessService accessService) {
        this.objectMapper = objectMapper;
        this.accessService = accessService;
    }

    private record DeviceSessionContext(UUID deviceId, UUID gymId, String deviceName) {}

    private final ConcurrentMap<UUID, WebSocketSession> sessionsByDevice = new ConcurrentHashMap<>();
    private final ConcurrentMap<UUID, Set<UUID>> devicesByGym = new ConcurrentHashMap<>();
    private final ConcurrentMap<String, DeviceSessionContext> contextBySession = new ConcurrentHashMap<>();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        log.info("Access bridge WebSocket connected: {}", session.getId());
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
        JsonNode payload = objectMapper.readTree(message.getPayload());
        String type = payload.path("type").asText();

        if ("REGISTER".equals(type)) {
            register(session, payload);
            return;
        }

        DeviceSessionContext ctx = contextBySession.get(session.getId());
        if (ctx == null) {
            closeUnauthorized(session, "REGISTER richiesto prima di inviare eventi");
            return;
        }

        if ("SCAN".equals(type)) {
            handleScan(session, payload, ctx);
        } else if ("SYNC_CARDS".equals(type)) {
            handleSyncCards(session, ctx.gymId());
        } else if ("COMMAND_RESULT".equals(type)) {
            log.info("Bridge command result gym={} device={} commandId={} success={}", ctx.gymId(), ctx.deviceId(),
                payload.path("commandId").asText(), payload.path("success").asBoolean());
        } else if ("PING".equals(type)) {
            send(session, Map.of("type", "PONG"));
        } else {
            send(session, Map.of("type", "ERROR", "message", "Messaggio bridge non supportato"));
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        DeviceSessionContext ctx = contextBySession.remove(session.getId());
        if (ctx != null) {
            if (sessionsByDevice.remove(ctx.deviceId(), session)) {
                devicesByGym.computeIfPresent(ctx.gymId(), (g, set) -> {
                    set.remove(ctx.deviceId());
                    return set.isEmpty() ? null : set;
                });
            }
            log.warn("Access bridge disconnected for gym {} device {}: {}", ctx.gymId(), ctx.deviceId(), status);
        }
    }

    public boolean sendOpenDoor(UUID gymId, int relaySeconds, String source) {
        Set<UUID> deviceIds = devicesByGym.get(gymId);
        if (deviceIds == null || deviceIds.isEmpty()) {
            log.warn("No connected access bridge for gym {}; door command not sent", gymId);
            return false;
        }

        boolean sentAny = false;
        for (UUID deviceId : deviceIds) {
            WebSocketSession session = sessionsByDevice.get(deviceId);
            if (session == null || !session.isOpen()) {
                continue;
            }
            try {
                send(session, Map.of(
                    "type", "OPEN_DOOR",
                    "commandId", UUID.randomUUID().toString(),
                    "deviceId", deviceId.toString(),
                    "relaySeconds", relaySeconds,
                    "source", source
                ));
                sentAny = true;
            } catch (IOException e) {
                sessionsByDevice.remove(deviceId, session);
                log.error("Cannot send door command to bridge device {} for gym {}", deviceId, gymId, e);
            }
        }
        return sentAny;
    }

    private void register(WebSocketSession session, JsonNode payload) throws IOException {
        String apiKey = payload.path("apiKey").asText(null);
        Optional<GymDevice> deviceOpt = accessService.authenticateBridgeDevice(apiKey);
        if (deviceOpt.isEmpty()) {
            closeUnauthorized(session, "Chiave bridge non valida");
            return;
        }

        GymDevice device = deviceOpt.get();
        UUID gymId = device.getGym().getId();
        UUID deviceId = device.getId();

        if (payload.hasNonNull("gymId") && !payload.path("gymId").asText("").isBlank()) {
            try {
                UUID claimedGymId = UUID.fromString(payload.path("gymId").asText());
                if (!gymId.equals(claimedGymId)) {
                    closeUnauthorized(session, "gymId non corrispondente al dispositivo");
                    return;
                }
            } catch (IllegalArgumentException e) {
                closeUnauthorized(session, "gymId non valido");
                return;
            }
        }

        WebSocketSession oldSession = sessionsByDevice.put(deviceId, session);
        contextBySession.put(session.getId(), new DeviceSessionContext(deviceId, gymId, device.getDeviceName()));
        devicesByGym.computeIfAbsent(gymId, k -> ConcurrentHashMap.newKeySet()).add(deviceId);

        if (oldSession != null && oldSession.isOpen() && oldSession != session) {
            contextBySession.remove(oldSession.getId());
            oldSession.close(CloseStatus.NORMAL.withReason("Nuovo bridge connesso"));
        }

        send(session, Map.of(
            "type", "REGISTERED",
            "gymId", gymId.toString(),
            "deviceId", deviceId.toString(),
            "deviceName", device.getDeviceName()
        ));
        log.info("Access bridge registered: gym={} deviceId={} name={}", gymId, deviceId, device.getDeviceName());
    }

    private void handleScan(WebSocketSession session, JsonNode payload, DeviceSessionContext ctx) throws IOException {
        String requestId = payload.path("requestId").asText();
        try {
            String reportedDeviceId = payload.path("deviceId").asText(null);
            AccessBridgeRequest request = new AccessBridgeRequest(
                payload.path("tagUid").asText(),
                (reportedDeviceId != null && !reportedDeviceId.isBlank()) ? reportedDeviceId : ctx.deviceName(),
                payload.path("deviceIp").asText(null)
            );
            AccessBridgeResponse result = TenantContext.callInTenant(ctx.gymId(),
                () -> accessService.validateBridge(request, ctx.gymId()));
            send(session, Map.of("type", "SCAN_RESULT", "requestId", requestId, "result", result));
        } catch (Exception e) {
            log.error("Cannot validate NFC scan from bridge", e);
            send(session, Map.of(
                "type", "SCAN_RESULT", "requestId", requestId,
                "result", Map.of("granted", false, "command", "DENY", "message", "Errore validazione accesso")
            ));
        }
    }

    private void handleSyncCards(WebSocketSession session, UUID gymId) {
        try {
            var cards = TenantContext.callInTenant(gymId,
                () -> accessService.getCardsForBridgeSync(gymId));
            send(session, Map.of(
                "type", "CARDS_SYNC",
                "cards", cards
            ));
            log.info("Sent {} cards for offline fallback sync to bridge (gym {})", cards.size(), gymId);
        } catch (Exception e) {
            log.error("Cannot sync cards for bridge (gym {})", gymId, e);
        }
    }

    private void send(WebSocketSession session, Object payload) throws IOException {
        synchronized (session) {
            session.sendMessage(new TextMessage(objectMapper.writeValueAsString(payload)));
        }
    }

    private void closeUnauthorized(WebSocketSession session, String reason) throws IOException {
        session.close(CloseStatus.POLICY_VIOLATION.withReason(reason));
    }
}
