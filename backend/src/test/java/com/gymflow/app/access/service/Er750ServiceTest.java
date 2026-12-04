package com.gymflow.app.access.service;

import com.gymflow.app.core.gym.GymSettingsService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.io.IOException;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class Er750ServiceTest {

    @Mock
    private GymSettingsService gymSettingsService;

    @Test
    void openDoor_skipsWhenNfcDisabled() throws IOException {
        UUID gymId = UUID.randomUUID();
        when(gymSettingsService.getSettings(gymId)).thenReturn(Map.of(
            "nfcEnabled", false,
            "nfcIp", "192.168.1.50",
            "nfcPort", 2167
        ));

        AtomicReference<Boolean> sent = new AtomicReference<>(false);
        Er750Service service = new Er750Service(gymSettingsService) {
            @Override
            protected void sendPacket(String readerIp, int port, byte[] packet, UUID g) {
                sent.set(true);
            }
        };

        service.openDoor(gymId);
        assertFalse(sent.get());
    }

    @Test
    void openDoor_usesTenantSettingsIpPortAndRelaySeconds() throws IOException {
        UUID gymId = UUID.randomUUID();
        when(gymSettingsService.getSettings(gymId)).thenReturn(Map.of(
            "nfcEnabled", true,
            "nfcIp", "192.168.1.99",
            "nfcPort", 3000,
            "nfcRelaySeconds", 5
        ));

        AtomicReference<String> capturedIp = new AtomicReference<>();
        AtomicReference<Integer> capturedPort = new AtomicReference<>();
        AtomicReference<byte[]> capturedPacket = new AtomicReference<>();

        Er750Service service = new Er750Service(gymSettingsService) {
            @Override
            protected void sendPacket(String readerIp, int port, byte[] packet, UUID g) {
                capturedIp.set(readerIp);
                capturedPort.set(port);
                capturedPacket.set(packet);
            }
        };

        service.openDoor(gymId);

        assertEquals("192.168.1.99", capturedIp.get());
        assertEquals(3000, capturedPort.get());
        assertNotNull(capturedPacket.get());
        assertEquals(8, capturedPacket.get().length);
        assertEquals((byte) 5, capturedPacket.get()[5]);
    }

    @Test
    void openDoor_rejectsInvalidRelaySecondsAndPort() {
        UUID gymId = UUID.randomUUID();
        Er750Service service = new Er750Service(gymSettingsService);

        when(gymSettingsService.getSettings(gymId)).thenReturn(Map.of(
            "nfcEnabled", true,
            "nfcIp", "192.168.1.99",
            "nfcPort", 2167,
            "nfcRelaySeconds", 99
        ));
        assertThrows(IllegalArgumentException.class, () -> service.openDoor(gymId));

        when(gymSettingsService.getSettings(gymId)).thenReturn(Map.of(
            "nfcEnabled", true,
            "nfcIp", "192.168.1.99",
            "nfcPort", 70000
        ));
        assertThrows(IllegalArgumentException.class, () -> service.openDoor(gymId));
    }
}
