package com.gymflow.app.core.gym;
import com.gymflow.app.shared.service.RealtimeEventService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class GymSettingsService {

    private final GymRepository gymRepository;
    private final RealtimeEventService realtimeEventService;

    @Autowired(required = false)
    private PasswordEncoder passwordEncoder;

    public static final String WELCOME_TEMPLATE_ID = "client-welcome";
    public static final String SUBSCRIPTION_EXPIRATION_ID = "subscription-expiration";
    public static final String CERTIFICATE_EXPIRATION_ID = "certificate-expiration";

    @Transactional(readOnly = true)
    @Cacheable(value = "gymSettings", key = "#gymId.toString()")
    public Map<String, Object> getSettings(UUID gymId) {
        log.debug("Fetching gym settings from DB for gymId={}", gymId);
        Gym gym = gymRepository.findById(gymId).orElseThrow();
        return gym.getSettings() != null ? gym.getSettings() : Map.of();
    }

    @Transactional
    @Caching(evict = {
        @CacheEvict(value = "gymSettings", key = "#gymId.toString()"),
        @CacheEvict(value = "emailTemplates", key = "#gymId.toString()"),
        @CacheEvict(value = "expirationTemplates", key = "#gymId.toString()")
    })
    public Map<String, Object> updateSettings(UUID gymId, Map<String, Object> settings) {
        log.debug("Updating gym settings in DB for gymId={}", gymId);
        Gym gym = gymRepository.findById(gymId).orElseThrow();
        Map<String, Object> currentSettings = gym.getSettings();
        Map<String, Object> updated;
        if (currentSettings != null) {
            updated = new HashMap<>(currentSettings);
            updated.putAll(settings);
        } else {
            updated = new HashMap<>(settings);
        }
        if (settings.containsKey("pinCode")) {
            Object rawPinObj = settings.get("pinCode");
            String rawPin = rawPinObj != null ? rawPinObj.toString().trim() : "";
            if ("********".equals(rawPin)) {
                if (currentSettings != null && currentSettings.containsKey("pinCode")) {
                    updated.put("pinCode", currentSettings.get("pinCode"));
                } else {
                    updated.remove("pinCode");
                }
            } else if (!rawPin.isEmpty() && !rawPin.startsWith("$2")) {
                PasswordEncoder encoder = passwordEncoder != null ? passwordEncoder : new BCryptPasswordEncoder(12);
                updated.put("pinCode", encoder.encode(rawPin));
            }
        }
        gym.setSettings(updated);
        gymRepository.save(gym);
        return updated;
    }

    @Transactional(readOnly = true)
    @Cacheable(value = "emailTemplates", key = "#gymId.toString()")
    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> getEmailTemplates(UUID gymId) {
        log.debug("Fetching email templates from DB for gymId={}", gymId);
        Gym gym = gymRepository.findById(gymId).orElseThrow();
        Map<String, Object> settings = gym.getSettings();
        if (settings != null && settings.containsKey("emailTemplates")) {
            return (List<Map<String, Object>>) settings.get("emailTemplates");
        }
        return List.of();
    }

    @Transactional
    @Caching(evict = {
        @CacheEvict(value = "emailTemplates", key = "#gymId.toString()"),
        @CacheEvict(value = "gymSettings", key = "#gymId.toString()")
    })
    public List<Map<String, Object>> updateEmailTemplates(UUID gymId, List<Map<String, Object>> emailTemplates) {
        log.debug("Updating email templates in DB for gymId={}", gymId);
        List<Map<String, Object>> sanitized = (emailTemplates != null ? emailTemplates : List.<Map<String, Object>>of())
            .stream()
            .map(t -> {
                Map<String, Object> copy = new HashMap<>(t);
                Object id = copy.get("id");
                if (id != null) {
                    copy.put("id", id.toString());
                }
                return copy;
            })
            .toList();

        Gym gym = gymRepository.findById(gymId).orElseThrow();
        Map<String, Object> currentSettings = gym.getSettings() != null
            ? new HashMap<>(gym.getSettings())
            : new HashMap<>();

        currentSettings.put("emailTemplates", sanitized);
        gym.setSettings(currentSettings);
        gymRepository.save(gym);
        realtimeEventService.publish(gymId, "EMAIL_TEMPLATE", "UPDATED");
        return sanitized;
    }

    @Transactional(readOnly = true)
    @Cacheable(value = "expirationTemplates", key = "#gymId.toString()")
    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> getExpirationTemplates(UUID gymId) {
        log.debug("Fetching expiration templates from DB for gymId={}", gymId);
        Gym gym = gymRepository.findById(gymId).orElseThrow();
        Map<String, Object> settings = gym.getSettings();
        if (settings != null && settings.containsKey("expirationTemplates")) {
            return normalizeExpirationTemplates((List<Map<String, Object>>) settings.get("expirationTemplates"));
        }
        return defaultExpirationTemplates();
    }

    @Transactional
    @Caching(evict = {
        @CacheEvict(value = "expirationTemplates", key = "#gymId.toString()"),
        @CacheEvict(value = "gymSettings", key = "#gymId.toString()")
    })
    public List<Map<String, Object>> updateExpirationTemplates(UUID gymId, List<Map<String, Object>> expirationTemplates) {
        log.debug("Updating expiration templates in DB for gymId={}", gymId);
        List<Map<String, Object>> normalizedTemplates = normalizeExpirationTemplates(expirationTemplates);
        Gym gym = gymRepository.findById(gymId).orElseThrow();
        Map<String, Object> currentSettings = gym.getSettings() != null
            ? new HashMap<>(gym.getSettings())
            : new HashMap<>();

        currentSettings.put("expirationTemplates", normalizedTemplates);
        gym.setSettings(currentSettings);
        gymRepository.save(gym);
        realtimeEventService.publish(gymId, "EXPIRATION_TEMPLATE", "UPDATED");
        return normalizedTemplates;
    }

    public List<Map<String, Object>> normalizeExpirationTemplates(List<Map<String, Object>> templates) {
        Map<String, Object> welcome = findExpirationTemplate(templates, WELCOME_TEMPLATE_ID, "benvenut");
        Map<String, Object> subscription = findExpirationTemplate(templates, SUBSCRIPTION_EXPIRATION_ID, "abbon");
        Map<String, Object> certificate = findExpirationTemplate(templates, CERTIFICATE_EXPIRATION_ID, "cert");

        return List.of(
            normalizeSystemTemplate(welcome, WELCOME_TEMPLATE_ID, "Email di Benvenuto", "Nuovo Iscritto", "user-plus", "text-success",
                "Benvenuto in {gymName}",
                "Ciao {name},<br><br>benvenuto in <strong>{gymName}</strong>! La tua scheda cliente è stata registrata con successo.<br><br>Il tuo codice iscritto è: <strong>#{clientCode}</strong>.<br><br>A presto,<br>Lo staff di {gymName}", false),
            normalizeSystemTemplate(subscription, SUBSCRIPTION_EXPIRATION_ID, "Abbonamento in scadenza", "Abbonamento", "dumbbell", "text-accent",
                "Avviso abbonamento in scadenza - {gymName}",
                "Ciao {name},<br><br>ti ricordiamo che il tuo abbonamento scadrà il <strong>{expiryDate}</strong>.<br><br>Passa in reception per il rinnovo.<br><br>Lo staff di {gymName}", true),
            normalizeSystemTemplate(certificate, CERTIFICATE_EXPIRATION_ID, "Certificato in scadenza", "Certificato", "activity", "text-warning",
                "Scadenza certificato medico - {gymName}",
                "Ciao {name},<br><br>ti ricordiamo che il tuo certificato medico scadrà il <strong>{expiryDate}</strong>.<br><br>Consegna il certificato aggiornato in reception prima della scadenza.<br><br>Lo staff di {gymName}", true)
        );
    }

    public List<Map<String, Object>> defaultExpirationTemplates() {
        return normalizeExpirationTemplates(List.of());
    }

    private Map<String, Object> findExpirationTemplate(List<Map<String, Object>> templates, String id, String textMatch) {
        if (templates == null) {
            return null;
        }

        return templates.stream()
            .filter(t -> {
                String templateId = String.valueOf(t.getOrDefault("id", ""));
                String category = String.valueOf(t.getOrDefault("category", ""));
                String name = String.valueOf(t.getOrDefault("name", ""));
                String haystack = (templateId + " " + category + " " + name).toLowerCase();
                return templateId.equals(id) || haystack.contains(textMatch);
            })
            .findFirst()
            .orElse(null);
    }

    private Map<String, Object> normalizeSystemTemplate(
            Map<String, Object> source,
            String id,
            String name,
            String category,
            String icon,
            String colorClass,
            String defaultSubject,
            String defaultBody,
            boolean requiresExpiry) {
        Map<String, Object> template = new HashMap<>();
        template.put("id", id);
        template.put("name", name);
        template.put("category", category);
        template.put("colorClass", colorClass);
        template.put("icon", icon);
        template.put("subject", defaultSubject);
        template.put("body", defaultBody);

        if (source != null) {
            Object subject = source.get("subject");
            Object body = source.get("body");
            if (subject != null && !subject.toString().isBlank()) {
                template.put("subject", subject.toString());
            }
            if (body != null && !body.toString().isBlank()) {
                String bodyStr = body.toString();
                if (requiresExpiry) {
                    bodyStr = ensureExpiryPlaceholder(bodyStr);
                }
                template.put("body", bodyStr);
            }
        }

        return template;
    }

    private String ensureExpiryPlaceholder(String body) {
        if (body.contains("{expiryDate}") || body.contains("{dataScadenza}")
                || body.contains("{data_scadenza}") || body.contains("{scadenza}")) {
            return body;
        }
        return body + "<br><br>Data di scadenza: <strong>{expiryDate}</strong>";
    }
}
