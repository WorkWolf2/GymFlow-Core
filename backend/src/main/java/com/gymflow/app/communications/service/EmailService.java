package com.gymflow.app.communications.service;

import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.shared.security.SecretCryptoService;
import com.gymflow.app.shared.security.SsrfValidator;
import com.gymflow.app.shared.service.RealtimeEventService;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.HtmlUtils;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

@Service
@RequiredArgsConstructor
@Slf4j
public class EmailService {

    private final JavaMailSender mailSender;
    private final GymRepository gymRepository;
    private final SecretCryptoService secretCryptoService;

    @Autowired(required = false)
    private RealtimeEventService realtimeEventService;

    private final ConcurrentHashMap<UUID, AtomicBoolean> bulkInFlightByGym = new ConcurrentHashMap<>();

    public record BulkRecipient(String email, String fullName) {}

    private int parsePort(Object portObj) {
        if (portObj == null) {
            return 587;
        }
        if (portObj instanceof Number) {
            return ((Number) portObj).intValue();
        }
        try {
            return (int) Double.parseDouble(portObj.toString());
        } catch (Exception e) {
            return 587;
        }
    }

    @org.springframework.beans.factory.annotation.Value("${spring.mail.username:}")
    private String defaultFromEmail;

    private void configureSender(JavaMailSenderImpl sender, String host, int port, String username, String password, boolean starttls) {
        sender.setHost(host);
        sender.setPort(port);
        sender.setUsername(username);
        sender.setPassword(password);
        sender.setDefaultEncoding("UTF-8");

        java.util.Properties props = sender.getJavaMailProperties();
        String protocol = port == 465 ? "smtps" : "smtp";
        String propertyPrefix = "mail." + protocol + ".";
        props.put("mail.transport.protocol", protocol);
        props.put(propertyPrefix + "auth", "true");
        // JavaMail keeps separate property namespaces for smtp and smtps. In
        // particular, port 465 must use mail.smtps.* or a connect can wait forever.
        props.put(propertyPrefix + "connectiontimeout", "8000");
        props.put(propertyPrefix + "timeout", "8000");
        props.put(propertyPrefix + "writetimeout", "8000");
        props.put(propertyPrefix + "ssl.protocols", "TLSv1.2 TLSv1.3");
        if (username != null && !username.isBlank()) {
            props.put(propertyPrefix + "from", username.trim());
        }

        if (port == 465) {
            props.put(propertyPrefix + "ssl.enable", "true");
        } else {
            props.put(propertyPrefix + "starttls.enable", String.valueOf(starttls));
            if (starttls) {
                props.put(propertyPrefix + "starttls.required", "false");
            }
        }
    }

    private String cleanPassword(String host, String password) {
        if (password == null) {
            return "";
        }
        password = password.trim();
        // If it's a 16-character Google App Password with space separators like "abcd efgh ijkl mnop"
        if (host != null && host.toLowerCase().contains("gmail") && password.length() == 19 && password.contains(" ")) {
            password = password.replace(" ", "");
        }
        return password;
    }

    public JavaMailSender getMailSender(UUID gymId) {
        if (gymId == null) {
            return mailSender;
        }

        Gym gym = gymRepository.findById(gymId).orElse(null);
        if (gym == null || gym.getSettings() == null) {
            return mailSender;
        }

        Map<String, Object> settings = gym.getSettings();
        String host = (String) settings.get("smtpHost");
        String username = (String) settings.get("smtpUsername");
        String password = (String) settings.get("smtpPassword");

        if (host != null && !host.isBlank() && username != null && !username.isBlank()) {
            try {
                SsrfValidator.validatePublicHost(host.trim());
                int port = parsePort(settings.get("smtpPort"));
                boolean starttls = Boolean.parseBoolean(String.valueOf(settings.getOrDefault("smtpStarttls", true)));
                String decryptedPwd = secretCryptoService.decrypt(password);
                String cleanPwd = cleanPassword(host, decryptedPwd);

                JavaMailSenderImpl dynamicSender = new JavaMailSenderImpl();
                configureSender(dynamicSender, host.trim(), port, username.trim(), cleanPwd, starttls);

                log.info("Utilizzo del server SMTP personalizzato per la palestra: {}", gym.getName());
                return dynamicSender;
            } catch (Exception e) {
                log.error("Errore nella configurazione SMTP personalizzata per la palestra {}, utilizzo del default", gym.getName(), e);
            }
        }

        return mailSender;
    }

    public void sendEmail(String to, String subject, String body) {
        sendEmail(null, to, subject, body);
    }

    public void sendEmail(UUID gymId, String to, String subject, String body) {
        JavaMailSender sender = getMailSender(gymId);
        Gym gym = gymId != null ? gymRepository.findById(gymId).orElse(null) : null;
        sendPreparedEmail(sender, gym, to, subject, body);
    }

    public void acquireBulkSendGuard(UUID gymId) {
        if (gymId == null) {
            return;
        }
        AtomicBoolean flag = bulkInFlightByGym.computeIfAbsent(gymId, k -> new AtomicBoolean(false));
        if (!flag.compareAndSet(false, true)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Invio email massivo già in corso per questa palestra.");
        }
    }

    public void releaseBulkSendGuard(UUID gymId) {
        if (gymId == null) {
            return;
        }
        AtomicBoolean flag = bulkInFlightByGym.get(gymId);
        if (flag != null) {
            flag.set(false);
        }
    }

    @Async("bulkEmailExecutor")
    public void sendBulkEmailsAsync(UUID gymId, String subject, String body, List<BulkRecipient> recipients) {
        int sent = 0;
        int failed = 0;
        try {
            Gym gym = gymId != null ? gymRepository.findById(gymId).orElse(null) : null;
            JavaMailSender sender = getMailSender(gymId);
            for (BulkRecipient recipient : recipients) {
                try {
                    String escapedName = HtmlUtils.htmlEscape(recipient.fullName() != null ? recipient.fullName() : "");
                    String customizedBody = body
                        .replace("{name}", escapedName)
                        .replace("{nome}", escapedName);
                    sendPreparedEmail(sender, gym, recipient.email(), subject, customizedBody);
                    sent++;
                } catch (Exception e) {
                    failed++;
                    log.warn("Errore invio bulk email a {} (gym={}): {}", recipient.email(), gymId, e.getMessage());
                }
            }
        } finally {
            releaseBulkSendGuard(gymId);
            if (realtimeEventService != null && gymId != null) {
                realtimeEventService.publish(gymId, "EMAIL", "BULK_SENT", null, Map.of("sent", sent, "failed", failed));
            }
        }
    }

    private void sendPreparedEmail(JavaMailSender sender, Gym gym, String to, String subject, String body) {
        String fromEmail = null;
        String fromPersonal = gym != null ? gym.getName() : "GymFlow";

        if (gym != null && gym.getSettings() != null) {
            Object smtpUser = gym.getSettings().get("smtpUsername");
            if (smtpUser != null && !smtpUser.toString().isBlank()) {
                fromEmail = smtpUser.toString().trim();
            }
            Object asdName = gym.getSettings().get("asdName");
            if (asdName != null && !asdName.toString().isBlank()) {
                fromPersonal = asdName.toString().trim();
            }
        }
        if ((fromEmail == null || fromEmail.isBlank()) && defaultFromEmail != null && !defaultFromEmail.isBlank()) {
            fromEmail = defaultFromEmail.trim();
        }

        try {
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            if (fromEmail != null && !fromEmail.isBlank()) {
                if (fromPersonal != null && !fromPersonal.isBlank()) {
                    helper.setFrom(fromEmail, fromPersonal);
                } else {
                    helper.setFrom(fromEmail);
                }
                String replyTo = (gym != null && gym.getEmail() != null && !gym.getEmail().isBlank())
                        ? gym.getEmail().trim()
                        : fromEmail;
                helper.setReplyTo(replyTo);
            }

            helper.setTo(to.trim());
            helper.setSubject(subject);
            // Send a multipart alternative: clients and spam filters receive a
            // readable text version while capable clients render the HTML version.
            helper.setText(toPlainText(body), body);

            sender.send(message);
            log.info("Email inviata con successo da <{}> a <{}> con oggetto: {}", fromEmail != null ? fromEmail : "default", to, subject);
        } catch (Exception e) {
            log.error("Errore durante l'invio della mail da <" + fromEmail + "> a <" + to + ">: " + e.getMessage(), e);
            throw new RuntimeException("Impossibile inviare la mail: " + e.getMessage(), e);
        }
    }

    /**
     * SMTP can take several seconds (or fail only after a network timeout). Do not
     * keep an operator's HTTP request and UI action open while it responds.
     */
    @Async("taskExecutor")
    public void sendEmailAsync(UUID gymId, String to, String subject, String body) {
        sendEmail(gymId, to, subject, body);
    }

    private String toPlainText(String html) {
        if (html == null || html.isBlank()) {
            return "";
        }
        String text = html
            .replaceAll("(?i)<br\\s*/?>", "\\n")
            .replaceAll("(?i)</p\\s*>", "\\n")
            .replaceAll("(?i)</div\\s*>", "\\n")
            .replaceAll("<[^>]+>", "");
        return HtmlUtils.htmlUnescape(text).replace('\u00A0', ' ').trim();
    }

    public java.util.Map<String, Object> testSmtpConnection(String host, int port, String username, String password, boolean starttls) {
        try {
            if (host == null || host.isBlank()) {
                return java.util.Map.of("success", false, "error", "Host SMTP mancante");
            }
            if (username == null || username.isBlank()) {
                return java.util.Map.of("success", false, "error", "Username (email) SMTP mancante");
            }
            if (password == null || password.isBlank()) {
                return java.util.Map.of("success", false, "error", "Password SMTP non specificata né salvata in precedenza");
            }

            String cleanHost = host.trim();
            SsrfValidator.validatePublicHost(cleanHost);
            String cleanUsername = username.trim();
            String decryptedPwd = secretCryptoService.decrypt(password);
            String cleanPwd = cleanPassword(cleanHost, decryptedPwd);

            JavaMailSenderImpl testSender = new JavaMailSenderImpl();
            configureSender(testSender, cleanHost, port, cleanUsername, cleanPwd, starttls);
            
            jakarta.mail.Session session = testSender.getSession();
            String protocol = (port == 465) ? "smtps" : "smtp";
            jakarta.mail.Transport transport = session.getTransport(protocol);
            transport.connect(cleanHost, port, cleanUsername, cleanPwd);
            transport.close();
            return java.util.Map.of("success", true, "message", "Connessione SMTP stabilita con successo!");
        } catch (Exception e) {
            log.error("Errore durante il test di connessione SMTP: " + e.getMessage(), e);
            String errorMsg = e.getMessage();
            if (e.getCause() != null && e.getCause().getMessage() != null) {
                errorMsg += " (" + e.getCause().getMessage() + ")";
            }
            return java.util.Map.of("success", false, "error", errorMsg);
        }
    }
}

