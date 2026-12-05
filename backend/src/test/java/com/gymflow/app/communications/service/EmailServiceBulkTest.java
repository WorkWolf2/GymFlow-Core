package com.gymflow.app.communications.service;

import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.shared.security.SecretCryptoService;
import com.gymflow.app.shared.service.RealtimeEventService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Properties;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmailServiceBulkTest {

    @Mock private JavaMailSender mailSender;
    @Mock private GymRepository gymRepository;
    @Mock private SecretCryptoService secretCryptoService;
    @Mock private RealtimeEventService realtimeEventService;

    private EmailService emailService;
    private UUID gymA;
    private UUID gymB;

    @BeforeEach
    void setUp() {
        emailService = new EmailService(mailSender, gymRepository, secretCryptoService);
        ReflectionTestUtils.setField(emailService, "realtimeEventService", realtimeEventService);
        ReflectionTestUtils.setField(emailService, "defaultFromEmail", "noreply@gymflow.test");
        gymA = UUID.randomUUID();
        gymB = UUID.randomUUID();
    }

    @Test
    void acquireBulkSendGuard_rejectsConcurrentSameGymWith409_allowsOtherGym() {
        emailService.acquireBulkSendGuard(gymA);

        ResponseStatusException conflict = assertThrows(ResponseStatusException.class,
            () -> emailService.acquireBulkSendGuard(gymA));
        assertEquals(HttpStatus.CONFLICT, conflict.getStatusCode());

        assertDoesNotThrow(() -> emailService.acquireBulkSendGuard(gymB));

        emailService.releaseBulkSendGuard(gymA);
        emailService.releaseBulkSendGuard(gymB);

        assertDoesNotThrow(() -> emailService.acquireBulkSendGuard(gymA));
        emailService.releaseBulkSendGuard(gymA);
    }

    @Test
    void sendBulkEmailsAsync_resolvesGymOnce_sendsAll_releasesGuard_andPublishesEvent() {
        Gym gym = Gym.builder().id(gymA).name("Gym Alpha").email("info@alpha.it").settings(Map.of()).build();
        when(gymRepository.findById(gymA)).thenReturn(Optional.of(gym));
        when(mailSender.createMimeMessage()).thenAnswer(inv -> new MimeMessage(Session.getDefaultInstance(new Properties())));

        emailService.acquireBulkSendGuard(gymA);
        List<EmailService.BulkRecipient> recipients = List.of(
            new EmailService.BulkRecipient("u1@test.it", "Mario Rossi"),
            new EmailService.BulkRecipient("u2@test.it", "Luca Bianchi")
        );

        emailService.sendBulkEmailsAsync(gymA, "Avviso", "<p>Ciao {nome}</p>", recipients);

        verify(mailSender, times(2)).send(any(MimeMessage.class));
        verify(realtimeEventService).publish(
            eq(gymA), eq("EMAIL"), eq("BULK_SENT"), isNull(), eq(Map.of("sent", 2, "failed", 0)));
        assertDoesNotThrow(() -> emailService.acquireBulkSendGuard(gymA));
        emailService.releaseBulkSendGuard(gymA);
    }
}
