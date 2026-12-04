package com.gymflow.app.access.service;

import com.gymflow.app.core.gym.GymSettingsService;
import com.gymflow.app.shared.security.SsrfValidator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.util.Map;
import java.util.UUID;

/**
 * @deprecated Legacy direct TCP integration for on-premise ER750 readers.
 * In multi-tenant cloud SaaS mode, door commands MUST go through {@link com.gymflow.app.access.nfc.AccessBridgeWebSocketHandler}.
 */
@Deprecated(forRemoval = true)
@Service
@RequiredArgsConstructor
@Slf4j
public class Er750Service {

    private static final int DEFAULT_PORT = 2167;
    private static final int DEFAULT_RELAY_SECONDS = 3;
    private static final int MIN_RELAY_SECONDS = 1;
    private static final int MAX_RELAY_SECONDS = 30;
    private static final int CONNECT_TIMEOUT_MS = 2_000;
    private static final int READ_TIMEOUT_MS = 1_500;

    private final GymSettingsService gymSettingsService;

    public void openDoor(UUID gymId) throws IOException {
        openDoor(gymId, null);
    }

    public void openDoor(UUID gymId, Integer overrideSeconds) throws IOException {
        if (gymId == null) {
            throw new IllegalArgumentException("gymId obbligatorio per aprire il lettore ER750");
        }

        Map<String, Object> settings = gymSettingsService.getSettings(gymId);
        if (!parseBoolean(settings.get("nfcEnabled"))) {
            log.debug("ER750 skipped for gym {}: nfcEnabled=false", gymId);
            return;
        }

        String readerIp = parseReaderIp(settings.get("nfcIp"));
        if (readerIp == null) {
            log.warn("ER750 skipped for gym {}: nfcIp non configurato", gymId);
            return;
        }

        int port = parsePort(settings.get("nfcPort"));
        int seconds = overrideSeconds != null
            ? overrideSeconds
            : parseRelaySeconds(settings.get("nfcRelaySeconds"));

        validateRelaySeconds(seconds);

        byte[] packet = buildOpenDoorPacket(seconds);
        sendPacket(readerIp, port, packet, gymId);
    }

    protected void sendPacket(String readerIp, int port, byte[] packet, UUID gymId) throws IOException {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(readerIp, port), CONNECT_TIMEOUT_MS);
            socket.setSoTimeout(READ_TIMEOUT_MS);

            OutputStream out = socket.getOutputStream();
            out.write(packet);
            out.flush();

            try {
                byte[] response = socket.getInputStream().readNBytes(64);
                log.debug("ER750 response (gym={}): {}", gymId, bytesToHex(response));
            } catch (SocketTimeoutException ignored) {
                log.debug("ER750 open-door command sent without response before timeout (gym={})", gymId);
            }
        }
    }

    byte[] buildOpenDoorPacket(int seconds) {
        validateRelaySeconds(seconds);

        byte[] cmd = {
            0x01,
            0x00,
            0x11,
            0x02,
            0x00,
            (byte) seconds
        };

        int crc = crc16(cmd, 1);

        byte[] packet = new byte[8];
        System.arraycopy(cmd, 0, packet, 0, cmd.length);
        packet[6] = (byte) (crc >> 8);
        packet[7] = (byte) crc;

        return packet;
    }

    private void validateRelaySeconds(int seconds) {
        if (seconds < MIN_RELAY_SECONDS || seconds > MAX_RELAY_SECONDS) {
            throw new IllegalArgumentException(
                "Durata relè ER750 non valida: " + seconds + "s (consentito " + MIN_RELAY_SECONDS + "-" + MAX_RELAY_SECONDS + "s)"
            );
        }
    }

    private boolean parseBoolean(Object val) {
        if (val instanceof Boolean b) {
            return b;
        }
        return val != null && Boolean.parseBoolean(val.toString());
    }

    private String parseReaderIp(Object val) {
        if (val == null) {
            return null;
        }
        String ip = val.toString().trim();
        if (ip.isEmpty() || "0.0.0.0".equals(ip)) {
            return null;
        }
        if (!ip.matches("^[a-zA-Z0-9.:-]+$")) {
            throw new IllegalArgumentException("Indirizzo IP/host lettore ER750 non valido: " + ip);
        }
        SsrfValidator.validateHardwareHost(ip);
        return ip;
    }

    private int parsePort(Object val) {
        int port = parseIntOrDefault(val, DEFAULT_PORT);
        if (port < 1 || port > 65535) {
            throw new IllegalArgumentException("Porta lettore ER750 non valida: " + port);
        }
        return port;
    }

    private int parseRelaySeconds(Object val) {
        return parseIntOrDefault(val, DEFAULT_RELAY_SECONDS);
    }

    private int parseIntOrDefault(Object val, int defaultValue) {
        if (val == null) {
            return defaultValue;
        }
        if (val instanceof Number n) {
            return n.intValue();
        }
        try {
            return Integer.parseInt(val.toString().trim());
        } catch (NumberFormatException e) {
            return defaultValue;
        }
    }

    private int crc16(byte[] data, int start) {
        int crc = 0xFFFF;
        for (int i = start; i < data.length; i++) {
            crc ^= (data[i] & 0xFF);
            for (int j = 0; j < 8; j++) {
                if ((crc & 1) != 0) {
                    crc = (crc >> 1) ^ 0xA001;
                } else {
                    crc >>= 1;
                }
            }
        }
        return crc & 0xFFFF;
    }

    private String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) {
            sb.append(String.format("%02X", b));
        }
        return sb.toString();
    }
}
