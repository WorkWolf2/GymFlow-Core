package com.gymflow.app.access.nfc;


import com.gymflow.app.access.entity.Access;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.access.entity.NfcTag;
import com.gymflow.app.access.entity.DenialReason;
import com.gymflow.app.access.repository.AccessRepository;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.access.repository.NfcTagRepository;
import com.gymflow.app.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

@Component
@RequiredArgsConstructor
@Slf4j
public class NfcConnectionHandler {

    private static final int BUFFER_SIZE = 1024;
    private static final String CMD_OPEN = "OPEN\n";
    private final ConcurrentMap<String, OutputStream> activeOutputs = new ConcurrentHashMap<>();

    private final NfcFrameParser frameParser;
    private final NfcAccessValidator accessValidator;
    private final NfcEventPublisher eventPublisher;
    private final AccessRepository accessRepository;
    private final GymRepository gymRepository;
    private final NfcTagRepository nfcTagRepository;
    private final com.gymflow.app.access.service.Er750Service er750Service;

    public void handle(Socket socket, String clientIp) {
        try (socket) {
            // Event connections are intentionally long-lived and can remain idle
            // for minutes between two badge scans. Keep them open indefinitely.
            socket.setSoTimeout(0);
            InputStream in = socket.getInputStream();
            OutputStream out = socket.getOutputStream();
            activeOutputs.put(clientIp, out);
            byte[] buffer = new byte[BUFFER_SIZE];

            int bytesRead;
            while ((bytesRead = in.read(buffer)) != -1) {
                processFrame(buffer, bytesRead, clientIp, out);
            }

        } catch (IOException e) {
            log.warn("NFC connection error from {}: {}", clientIp, e.getMessage());
        } finally {
            activeOutputs.remove(clientIp);
        }
    }

    public boolean openDoor() {
        activeOutputs.values().removeIf(out -> !writeCommand(out, CMD_OPEN));
        return true;
    }

    private void processFrame(byte[] raw, int length, String clientIp, OutputStream out) throws IOException {
        try {
            frameParser.parseFrame(raw, length).ifPresentOrElse(
                frame -> handleFrame(frame, clientIp, out),
                () -> {
                    log.warn("Could not parse NFC frame from {}", clientIp);
                    writeCommand(out, "DENY:INVALID_FRAME\n");
                }
            );
        } catch (Exception e) {
            log.error("Unhandled NFC frame error from {}", clientIp, e);
            writeCommand(out, "DENY:SERVER_ERROR\n");
        }
    }

    private void handleFrame(NfcFrameParser.NfcFrame frame, String clientIp, OutputStream out) {
        log.debug("NFC frame: tag={} device={} ip={}", frame.tagUid(), frame.deviceId(), clientIp);

        NfcAccessValidator.ValidationResult result = accessValidator.validate(frame.tagUid());
        Runnable postValidation = () -> handleValidatedFrame(frame, clientIp, out, result);
        if (result.gymId() != null) {
            TenantContext.runInTenant(result.gymId(), postValidation);
        } else {
            postValidation.run();
        }
    }

    private void handleValidatedFrame(NfcFrameParser.NfcFrame frame, String clientIp, OutputStream out,
                                      NfcAccessValidator.ValidationResult result) {

        // persist access log
        Gym gym = resolveGym(result);
        Access access = Access.builder()
            .gym(gym)
            .user(result.user())
            .nfcTagUid(frame.tagUid())
            .deviceId(frame.deviceId())
            .deviceIp(clientIp)
            .granted(result.granted())
            .denialReason(result.denialReason())
            .build();
        accessRepository.save(access);

        // send door command
        String cmd = result.granted()
            ? CMD_OPEN
            : "DENY:" + result.denialReason().name() + "\n";
        writeCommand(out, cmd);
        
        if (result.granted() && gym != null) {
            try {
                er750Service.openDoor(gym.getId());
            } catch (Exception e) {
                log.error("Failed to open ER750 door on tag scan for gym {}", gym.getId(), e);
            }
        }

        // push WebSocket events
        if (result.denialReason() == DenialReason.TAG_UNKNOWN) {
            saveUnknownTag(frame.tagUid(), gym);
            if (gym != null) {
                eventPublisher.publishUnknownTag(gym.getId(), frame.tagUid(), frame.deviceId());
            }
        } else {
            eventPublisher.publishAccessEvent(access, result.user(), frame.deviceId(), result.remainingEntries(), result.packageName());
        }

        if (!result.granted()) {
            log.info("Access DENIED for tag {} device {} reason {}", frame.tagUid(), frame.deviceId(), result.denialReason());
        }
    }

    private void saveUnknownTag(String tagUid, Gym gym) {
        if (gym == null) return;
        nfcTagRepository.findByTagUid(tagUid)
            .ifPresentOrElse(tag -> {
                if (!tag.isActive()) {
                    tag.setActive(true);
                    tag.setGym(gym);
                    nfcTagRepository.save(tag);
                }
            }, () -> {
                NfcTag tag = NfcTag.builder()
                    .gym(gym)
                    .tagUid(tagUid)
                    .active(true)
                    .build();
                nfcTagRepository.save(tag);
            });
    }

    private Gym resolveGym(NfcAccessValidator.ValidationResult result) {
        if (result.gymId() == null) {
            return null;
        }
        return gymRepository.findById(result.gymId()).orElse(null);
    }

    private boolean writeCommand(OutputStream out, String command) {
        try {
            synchronized (out) {
                out.write(command.getBytes(StandardCharsets.UTF_8));
                out.flush();
            }
            return true;
        } catch (IOException e) {
            log.error("Failed to send NFC command {}", command.trim(), e);
            return false;
        }
    }
}
