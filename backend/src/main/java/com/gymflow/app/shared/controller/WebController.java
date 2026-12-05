package com.gymflow.app.shared.controller;

import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.platform.entity.TenantPlan;
import com.gymflow.app.platform.service.EntitlementService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;

@Controller
public class WebController {

    @Autowired(required = false)
    private GymRepository gymRepository;

    @Autowired(required = false)
    private EntitlementService entitlementService;

    @ModelAttribute
    public void addCurrentPath(Model model, HttpServletRequest request, Authentication authentication) {
        model.addAttribute("currentPath", request.getRequestURI());
        if (authentication != null && authentication.getPrincipal() instanceof StaffUserDetails details) {
            model.addAttribute("currentGymId", details.getGymId().toString());
            if (gymRepository != null) {
                Gym gym = gymRepository.findById(details.getGymId()).orElse(null);
                if (gym != null) {
                    model.addAttribute("currentGymName", gym.getName());
                    model.addAttribute("currentGymSlug", gym.getSlug());
                    String accentRgb = resolveAccentRgb(gym);
                    if (accentRgb != null) {
                        model.addAttribute("currentGymAccentRgb", accentRgb);
                    }
                }
            }
        }
    }

    private String resolveAccentRgb(Gym gym) {
        if (gym.getSettings() == null) {
            return null;
        }
        Object raw = gym.getSettings().get("accentColor");
        if (raw == null || raw.toString().isBlank()) {
            raw = gym.getSettings().get("publicBookingAccentColor");
        }
        if (raw == null) {
            return null;
        }
        String hex = raw.toString().trim();
        if (hex.startsWith("#")) {
            hex = hex.substring(1);
        }
        if (!hex.matches("^[0-9a-fA-F]{6}$")) {
            return null;
        }
        int r = Integer.parseInt(hex.substring(0, 2), 16);
        int g = Integer.parseInt(hex.substring(2, 4), 16);
        int b = Integer.parseInt(hex.substring(4, 6), 16);
        return r + " " + g + " " + b;
    }

    @GetMapping("/login")
    public String loginPage(Model model) {
        model.addAttribute("title", "Login");
        return "login";
    }

    @GetMapping("/change-password")
    public String changePasswordPage(Authentication authentication, Model model) {
        if (authentication != null && authentication.getPrincipal() instanceof StaffUserDetails details) {
            if (!details.isLicenseValid()) {
                return populateExpiredModel(details, model);
            }
            if (!details.isMustChangePassword()) {
                return "redirect:/";
            }
        }
        model.addAttribute("title", "Cambio Password Obbligatorio");
        return "change-password";
    }

    @GetMapping("/suspended")
    public String suspendedPage(Model model) {
        model.addAttribute("title", "Palestra Sospesa");
        return "suspended";
    }

    @GetMapping("/onboarding")
    public String onboardingPage(Authentication authentication, Model model) {
        String expired = checkLicense(authentication, model);
        if (expired != null) return expired;
        model.addAttribute("title", "Configurazione Iniziale");
        return "onboarding";
    }

    @GetMapping({"/prenota", "/booking", "/public/reservations"})
    public String publicBookingPage(HttpServletRequest request, Model model) {
        model.addAttribute("title", "Prenotazione Palestra");
        String slug = extractSubdomainSlug(request.getHeader("Host"));
        if (slug != null) {
            model.addAttribute("gymSlug", slug);
        }
        return "prenota";
    }

    @GetMapping({"/prenota/{slug}", "/p/{slug}/prenota"})
    public String publicBookingPageBySlug(@PathVariable String slug, Model model) {
        if (gymRepository != null && entitlementService != null) {
            Gym gym = gymRepository.findBySlugIgnoreCase(slug).orElse(null);
            if (gym != null && !entitlementService.isFeatureEnabled(gym.getId(), "PUBLIC_BOOKING")) {
                populateLockedModel(model, gym.getId(), "PUBLIC_BOOKING", "Prenotazioni Online",
                    "Le prenotazioni online non sono incluse nel piano attivo di questa palestra.", true);
                return "feature-locked";
            }
        }
        model.addAttribute("title", "Prenotazione Palestra");
        model.addAttribute("gymSlug", slug);
        return "prenota";
    }

    @GetMapping({"/", "/dashboard"})
    public String dashboard(HttpServletRequest request, Authentication authentication, Model model) {
        String host = request.getHeader("Host");
        if (host != null) {
            String lowerHost = host.toLowerCase();
            if (lowerHost.startsWith("prenota") || lowerHost.startsWith("booking")) {
                model.addAttribute("title", "Prenotazione Palestra");
                return "prenota";
            }
        }
        String expired = checkLicense(authentication, model);
        if (expired != null) return expired;
        model.addAttribute("title", "Dashboard");
        return "dashboard";
    }

    private String extractSubdomainSlug(String host) {
        if (host == null || host.isBlank()) {
            return null;
        }
        String cleanHost = host.split(":")[0].trim().toLowerCase();
        if (cleanHost.matches("^\\d+\\.\\d+\\.\\d+\\.\\d+$") || "localhost".equals(cleanHost)) {
            return null;
        }
        String[] parts = cleanHost.split("\\.");
        if (parts.length < 3) {
            return null;
        }
        String sub = parts[0];
        if ("www".equals(sub) || "admin".equals(sub) || "prenota".equals(sub) || "booking".equals(sub) || "app".equals(sub)) {
            return null;
        }
        return sub;
    }

    @GetMapping("/clients/new")
    public String newClient(Authentication authentication, Model model) {
        String expired = checkLicense(authentication, model);
        if (expired != null) return expired;
        model.addAttribute("title", "Nuovo Cliente");
        return "client-form";
    }

    @GetMapping("/clients")
    public String clients(Authentication authentication, Model model) {
        String expired = checkLicense(authentication, model);
        if (expired != null) return expired;
        model.addAttribute("title", "Clienti");
        return "clients";
    }

    @GetMapping("/clients/{id}")
    public String clientDetail(@PathVariable("id") String id, Authentication authentication, Model model) {
        String expired = checkLicense(authentication, model);
        if (expired != null) return expired;
        model.addAttribute("title", "Dettaglio Cliente");
        model.addAttribute("clientId", id);
        return "client-detail";
    }

    @GetMapping("/accesses")
    public String accesses(Authentication authentication, Model model) {
        String locked = gateFeature(authentication, model, "NFC_BRIDGE", "Accessi & Tornelli NFC",
            "Monitora gli ingressi in tempo reale, gestisci tessere NFC e collega i tornelli Access Bridge.");
        if (locked != null) return locked;
        model.addAttribute("title", "Accessi");
        return "accesses";
    }

    @GetMapping("/reservations")
    public String reservations(Authentication authentication, Model model) {
        String locked = gateFeature(authentication, model, "PUBLIC_BOOKING", "Prenotazioni Corsi",
            "Gestisci il calendario corsi, gli slot orari e le prenotazioni online dei tuoi soci.");
        if (locked != null) return locked;
        model.addAttribute("title", "Prenotazioni");
        return "reservations";
    }

    @GetMapping("/payments")
    public String payments(Authentication authentication, Model model) {
        String expired = checkLicense(authentication, model);
        if (expired != null) return expired;
        model.addAttribute("title", "Incassi");
        return "payments";
    }

    @GetMapping("/subscriptions")
    public String subscriptions(Authentication authentication, Model model) {
        String expired = checkLicense(authentication, model);
        if (expired != null) return expired;
        model.addAttribute("title", "Abbonamenti");
        return "subscriptions";
    }

    @GetMapping("/courses")
    public String courses(Authentication authentication, Model model) {
        String locked = gateFeature(authentication, model, "COURSES", "Gestione Corsi",
            "Organizza le tipologie di corso, i corsi della palestra, gli istruttori e associa gli abbonamenti.");
        if (locked != null) return locked;
        model.addAttribute("title", "Corsi");
        return "courses";
    }

    @GetMapping("/emails")
    public String emails(Authentication authentication, Model model) {
        String locked = gateFeature(authentication, model, "BULK_EMAIL", "Comunicazioni Email",
            "Invia email massive, promemoria scadenze automatici e comunicazioni ai tuoi iscritti.");
        if (locked != null) return locked;
        model.addAttribute("title", "Invio Email");
        return "emails";
    }

    @GetMapping("/reports")
    public String reports(Authentication authentication, Model model) {
        String locked = gateFeature(authentication, model, "ADVANCED_REPORTS", "Report & Statistiche",
            "Esporta report CSV/PDF dettagliati, analisi incassi e statistiche avanzate della palestra.");
        if (locked != null) return locked;
        model.addAttribute("title", "Report");
        return "reports";
    }

    @GetMapping("/activity")
    public String activity(Authentication authentication, Model model) {
        String expired = checkLicense(authentication, model);
        if (expired != null) return expired;
        model.addAttribute("title", "Attività");
        return "activity";
    }

    @GetMapping("/settings")
    public String settings(Authentication authentication, Model model) {
        String expired = checkLicense(authentication, model);
        if (expired != null) return expired;
        model.addAttribute("title", "Impostazioni");
        return "settings";
    }

    private String checkLicense(Authentication authentication, Model model) {
        if (authentication != null && authentication.getPrincipal() instanceof StaffUserDetails details) {
            if (!details.isLicenseValid()) {
                return populateExpiredModel(details, model);
            }
            if (details.isMustChangePassword()) {
                return "redirect:/change-password";
            }
        }
        return null;
    }

    private String populateExpiredModel(StaffUserDetails details, Model model) {
        TenantPlan plan = entitlementService != null
            ? entitlementService.resolveActivePlan(details.getGymId()).orElse(null)
            : null;
        model.addAttribute("title", "Licenza Scaduta");
        model.addAttribute("currentPlanName", plan != null ? plan.getName() : "Base");
        model.addAttribute("currentPlanCode", plan != null ? plan.getCode() : "BASE");
        return "license-expired";
    }

    private String gateFeature(
        Authentication authentication,
        Model model,
        String featureKey,
        String featureName,
        String featureDescription
    ) {
        String expired = checkLicense(authentication, model);
        if (expired != null) {
            return expired;
        }
        if (entitlementService == null || authentication == null
                || !(authentication.getPrincipal() instanceof StaffUserDetails details)) {
            return null;
        }
        if (entitlementService.isFeatureEnabled(details.getGymId(), featureKey)) {
            return null;
        }
        populateLockedModel(model, details.getGymId(), featureKey, featureName, featureDescription, false);
        return "feature-locked";
    }

    private void populateLockedModel(
        Model model,
        java.util.UUID gymId,
        String featureKey,
        String featureName,
        String featureDescription,
        boolean hideNav
    ) {
        TenantPlan plan = entitlementService.resolveActivePlan(gymId).orElse(null);
        model.addAttribute("title", "Funzionalità non inclusa");
        model.addAttribute("hideNav", hideNav);
        model.addAttribute("lockedFeatureKey", featureKey);
        model.addAttribute("lockedFeatureName", featureName);
        model.addAttribute("lockedFeatureDescription", featureDescription);
        model.addAttribute("currentPlanName", plan != null ? plan.getName() : "Base");
        model.addAttribute("currentPlanCode", plan != null ? plan.getCode() : "BASE");
    }
}
