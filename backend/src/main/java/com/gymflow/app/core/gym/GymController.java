package com.gymflow.app.core.gym;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.auth.ratelimit.ClientIpResolver;
import com.gymflow.app.communications.service.EmailService;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.security.SecretCryptoService;
import com.gymflow.app.shared.service.RealtimeEventService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/gym")
@RequiredArgsConstructor
public class GymController {

    private final GymRepository gymRepository;
    private final EmailService emailService;
    private final RealtimeEventService realtimeEventService;
    private final GymSettingsService gymSettingsService;
    private final SecretCryptoService secretCryptoService;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    @GetMapping("/settings")
    @PreAuthorize("hasAuthority('USER_READ')")
    public ResponseEntity<Map<String, Object>> getSettings(@AuthenticationPrincipal StaffUserDetails userDetails) {
        return ResponseEntity.ok(maskSensitiveSettings(gymSettingsService.getSettings(userDetails.getGymId())));
    }

    @PostMapping("/settings")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SETTINGS_WRITE')")
    public ResponseEntity<Map<String, Object>> updateSettings(
            @AuthenticationPrincipal StaffUserDetails userDetails,
            @RequestBody Map<String, Object> settings) {
        Map<String, Object> updated = gymSettingsService.updateSettings(userDetails.getGymId(), settings);
        realtimeEventService.publish(userDetails.getGymId(), "SETTINGS", "UPDATED");
        return ResponseEntity.ok(maskSensitiveSettings(updated));
    }

    private Map<String, Object> maskSensitiveSettings(Map<String, Object> settings) {
        if (settings == null || settings.isEmpty()) {
            return Map.of();
        }
        Map<String, Object> copy = new HashMap<>(settings);
        if (copy.containsKey("smtpPassword")) {
            Object pwd = copy.get("smtpPassword");
            copy.put("hasSmtpPassword", pwd != null && !pwd.toString().isBlank());
            copy.put("smtpPassword", "");
        }
        if (copy.containsKey("pinCode")) {
            Object pin = copy.get("pinCode");
            copy.put("hasPin", pin != null && !pin.toString().isBlank());
            copy.put("pinCode", "");
        }
        return copy;
    }

    @GetMapping("/settings/smtp")
    @PreAuthorize("hasAuthority('USER_READ')")
    public ResponseEntity<Map<String, Object>> getSmtpSettings(@AuthenticationPrincipal StaffUserDetails userDetails) {
        Gym gym = gymRepository.findById(userDetails.getGymId()).orElseThrow();
        Map<String, Object> settings = gym.getSettings();
        Map<String, Object> smtpConfig = new HashMap<>();
        if (settings != null) {
            smtpConfig.put("smtpHost", settings.getOrDefault("smtpHost", ""));
            smtpConfig.put("smtpPort", settings.getOrDefault("smtpPort", 587));
            smtpConfig.put("smtpUsername", settings.getOrDefault("smtpUsername", ""));
            smtpConfig.put("smtpStarttls", settings.getOrDefault("smtpStarttls", true));
            
            String pwd = (String) settings.get("smtpPassword");
            boolean hasPassword = pwd != null && !pwd.isBlank();
            smtpConfig.put("hasPassword", hasPassword);
            smtpConfig.put("smtpPassword", "");
        } else {
            smtpConfig.put("smtpHost", "");
            smtpConfig.put("smtpPort", 587);
            smtpConfig.put("smtpUsername", "");
            smtpConfig.put("smtpPassword", "");
            smtpConfig.put("smtpStarttls", true);
            smtpConfig.put("hasPassword", false);
        }
        return ResponseEntity.ok(smtpConfig);
    }

    @PostMapping("/settings/smtp")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SETTINGS_WRITE')")
    public ResponseEntity<Map<String, Object>> updateSmtpSettings(
            @AuthenticationPrincipal StaffUserDetails userDetails,
            @RequestBody Map<String, Object> smtpSettings) {
        Gym gym = gymRepository.findById(userDetails.getGymId()).orElseThrow();
        Map<String, Object> currentSettings = gym.getSettings() != null 
            ? new HashMap<>(gym.getSettings()) 
            : new HashMap<>();
        
        currentSettings.put("smtpHost", smtpSettings.get("smtpHost"));
        currentSettings.put("smtpPort", smtpSettings.get("smtpPort"));
        currentSettings.put("smtpUsername", smtpSettings.get("smtpUsername"));
        currentSettings.put("smtpStarttls", smtpSettings.get("smtpStarttls"));
        
        String newPassword = (String) smtpSettings.get("smtpPassword");
        if (newPassword != null && !newPassword.isBlank() && !newPassword.equals("********")) {
            currentSettings.put("smtpPassword", secretCryptoService.encrypt(newPassword.trim()));
        }
        
        gym.setSettings(currentSettings);
        gymRepository.save(gym);
        realtimeEventService.publish(userDetails.getGymId(), "SETTINGS", "SMTP_UPDATED");

        Map<String, Object> response = new HashMap<>(currentSettings);
        String savedPwd = (String) currentSettings.get("smtpPassword");
        response.put("hasPassword", savedPwd != null && !savedPwd.isBlank());
        response.put("smtpPassword", "");
        return ResponseEntity.ok(response);
    }

    @PostMapping("/settings/smtp/test")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SETTINGS_WRITE')")
    public ResponseEntity<Map<String, Object>> testSmtpSettings(
            @AuthenticationPrincipal StaffUserDetails userDetails,
            @RequestBody Map<String, Object> smtpSettings) {
        Gym gym = gymRepository.findById(userDetails.getGymId()).orElseThrow();
        
        String host = (String) smtpSettings.get("smtpHost");
        
        Object portObj = smtpSettings.get("smtpPort");
        int port = 587;
        if (portObj != null) {
            if (portObj instanceof Number) {
                port = ((Number) portObj).intValue();
            } else {
                try {
                    port = (int) Double.parseDouble(portObj.toString());
                } catch (Exception e) {
                    port = 587;
                }
            }
        }
        
        String username = (String) smtpSettings.get("smtpUsername");
        String password = (String) smtpSettings.get("smtpPassword");
        boolean starttls = Boolean.parseBoolean(String.valueOf(smtpSettings.getOrDefault("smtpStarttls", true)));
        
        if (password == null || password.isBlank() || "********".equals(password)) {
            Map<String, Object> current = gym.getSettings();
            if (current != null && current.get("smtpPassword") != null) {
                password = (String) current.get("smtpPassword");
            }
        }
        
        java.util.Map<String, Object> result = emailService.testSmtpConnection(host, port, username, password, starttls);
        boolean success = (Boolean) result.getOrDefault("success", false);
        if (success) {
            return ResponseEntity.ok(java.util.Map.of("success", true, "message", result.getOrDefault("message", "Connessione SMTP stabilita con successo!")));
        } else {
            return ResponseEntity.badRequest().body(java.util.Map.of(
                "success", false,
                "message", result.getOrDefault("error", "Impossibile stabilire la connessione SMTP. Verifica i parametri inseriti."),
                "error", result.getOrDefault("error", "")));
        }
    }

    @PostMapping("/settings/smtp/send-test")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SETTINGS_WRITE')")
    public ResponseEntity<Map<String, Object>> sendTestEmail(
            @AuthenticationPrincipal StaffUserDetails userDetails,
            @RequestBody Map<String, Object> request) {
        Gym gym = gymRepository.findById(userDetails.getGymId()).orElseThrow();
        String to = (String) request.get("toEmail");
        if (to == null || to.isBlank()) {
            if (gym.getSettings() != null) {
                to = (String) gym.getSettings().get("smtpUsername");
            }
        }
        if (to == null || to.isBlank()) {
            to = userDetails.getUsername(); // staff email
        }
        if (to == null || to.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Indirizzo email di destinazione mancante."));
        }

        try {
            String subject = "Test Configurazione Email - " + gym.getName();
            String body = "<div style=\"font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; rounded: 8px;\">"
                    + "<h2 style=\"color: #10b981; margin-top: 0;\">✓ Test Connessione & Invio Email Riuscito!</h2>"
                    + "<p>Se stai leggendo questa email, il tuo server SMTP per <strong>" + gym.getName() + "</strong> è configurato e funzionante correttamente su GymFlow.</p>"
                    + "<hr style=\"border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;\" />"
                    + "<p style=\"font-size: 13px; color: #6b7280;\">Data e ora di invio: <strong>"
                    + java.time.LocalDateTime.now().format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss"))
                    + "</strong></p>"
                    + "</div>";
            
            emailService.sendEmail(gym.getId(), to.trim(), subject, body);
            return ResponseEntity.ok(Map.of("success", true, "message", "Email di prova inviata con successo a " + to + "! Controlla la tua casella di posta (inclusa la cartella Spam)."));
        } catch (Exception e) {
            String errorMsg = e.getMessage();
            if (e.getCause() != null && e.getCause().getMessage() != null) {
                errorMsg += " (" + e.getCause().getMessage() + ")";
            }
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", errorMsg));
        }
    }

    @PostMapping("/settings/email-templates")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SETTINGS_WRITE')")
    public ResponseEntity<List<Map<String, Object>>> updateEmailTemplates(
            @AuthenticationPrincipal StaffUserDetails userDetails,
            @RequestBody List<Map<String, Object>> emailTemplates) {
        return ResponseEntity.ok(gymSettingsService.updateEmailTemplates(userDetails.getGymId(), emailTemplates));
    }

    @GetMapping("/settings/expiration-templates")
    @PreAuthorize("hasAuthority('USER_READ')")
    public ResponseEntity<List<Map<String, Object>>> getExpirationTemplates(@AuthenticationPrincipal StaffUserDetails userDetails) {
        return ResponseEntity.ok(gymSettingsService.getExpirationTemplates(userDetails.getGymId()));
    }

    @GetMapping("/settings/email-templates")
    @PreAuthorize("hasAuthority('USER_READ')")
    public ResponseEntity<List<Map<String, Object>>> getEmailTemplates(@AuthenticationPrincipal StaffUserDetails userDetails) {
        return ResponseEntity.ok(gymSettingsService.getEmailTemplates(userDetails.getGymId()));
    }

    @PostMapping("/settings/expiration-templates")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SETTINGS_WRITE')")
    public ResponseEntity<List<Map<String, Object>>> updateExpirationTemplates(
            @AuthenticationPrincipal StaffUserDetails userDetails,
            @RequestBody List<Map<String, Object>> expirationTemplates) {
        return ResponseEntity.ok(gymSettingsService.updateExpirationTemplates(userDetails.getGymId(), expirationTemplates));
    }

    @PostMapping("/settings/verify-pin")
    @PreAuthorize("hasAuthority('USER_READ')")
    public ResponseEntity<Map<String, Object>> verifyPin(
            @AuthenticationPrincipal StaffUserDetails userDetails,
            @RequestBody Map<String, String> request) {
        String inputPin = request != null ? request.getOrDefault("pin", "").trim() : "";
        Map<String, Object> settings = gymSettingsService.getSettings(userDetails.getGymId());
        boolean pinEnabled = Boolean.TRUE.equals(settings.get("pinEnabled"));
        String configuredPin = (String) settings.getOrDefault("pinCode", "");

        if (!pinEnabled || configuredPin == null || configuredPin.isBlank()) {
            return ResponseEntity.ok(Map.of("valid", true, "pinRequired", false));
        }

        boolean valid = configuredPin.startsWith("$2")
            ? passwordEncoder.matches(inputPin, configuredPin)
            : configuredPin.equals(inputPin);
        return ResponseEntity.ok(Map.of("valid", valid, "pinRequired", true));
    }

    @PostMapping("/onboarding/complete")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SETTINGS_WRITE')")
    public ResponseEntity<Map<String, Object>> completeOnboarding(
            @AuthenticationPrincipal StaffUserDetails userDetails,
            @RequestBody(required = false) Map<String, Object> body,
            HttpServletRequest httpRequest) {
        if (body != null && !Boolean.TRUE.equals(body.get("termsAccepted"))) {
            throw new BusinessException("Devi accettare i Termini di Servizio e il DPA (Art. 28 GDPR)");
        }
        String dpaVersion = body != null && body.get("dpaVersion") != null
            ? body.get("dpaVersion").toString().trim()
            : "2026.1";

        Gym gym = gymRepository.findById(userDetails.getGymId()).orElseThrow();
        Map<String, Object> settings = gym.getSettings() != null
            ? new HashMap<>(gym.getSettings())
            : new HashMap<>();
        settings.put("onboardingCompleted", true);
        settings.put("termsAcceptedAt", OffsetDateTime.now().toString());
        settings.put("dpaVersion", dpaVersion);
        settings.put("termsAcceptedByStaffId", userDetails.getUserId() != null ? userDetails.getUserId().toString() : null);
        settings.put("termsAcceptedIp", ClientIpResolver.resolveClientIp(httpRequest));

        gym.setSettings(settings);
        if ("ONBOARDING".equalsIgnoreCase(gym.getStatus())) {
            gym.setStatus("ACTIVE");
        }
        gymRepository.save(gym);

        auditService.log("ONBOARDING_TERMS_ACCEPTED", "Gym", gym.getId().toString(), null,
            Map.of("dpaVersion", dpaVersion, "acceptedAt", settings.get("termsAcceptedAt")));

        return ResponseEntity.ok(Map.of(
            "onboardingCompleted", true,
            "status", gym.getStatus(),
            "dpaVersion", dpaVersion
        ));
    }
}
