package com.gymflow.app.shared.controller;

import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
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
                }
            }
        }
    }

    @GetMapping("/login")
    public String loginPage(Model model) {
        model.addAttribute("title", "Login");
        return "login";
    }

    @GetMapping("/suspended")
    public String suspendedPage(Model model) {
        model.addAttribute("title", "Palestra Sospesa");
        return "suspended";
    }

    @GetMapping("/onboarding")
    public String onboardingPage(Model model) {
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
        model.addAttribute("title", "Prenotazione Palestra");
        model.addAttribute("gymSlug", slug);
        return "prenota";
    }

    @GetMapping({"/", "/dashboard"})
    public String dashboard(HttpServletRequest request, Model model) {
        String host = request.getHeader("Host");
        if (host != null) {
            String lowerHost = host.toLowerCase();
            if (lowerHost.startsWith("prenota") || lowerHost.startsWith("booking")) {
                model.addAttribute("title", "Prenotazione Palestra");
                return "prenota";
            }
        }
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
    public String newClient(Model model) {
        model.addAttribute("title", "Nuovo Cliente");
        return "client-form";
    }

    @GetMapping("/clients")
    public String clients(Model model) {
        model.addAttribute("title", "Clienti");
        return "clients";
    }

    @GetMapping("/clients/{id}")
    public String clientDetail(@PathVariable("id") String id, Model model) {
        model.addAttribute("title", "Dettaglio Cliente");
        model.addAttribute("clientId", id);
        return "client-detail";
    }

    @GetMapping("/accesses")
    public String accesses(Model model) {
        model.addAttribute("title", "Accessi");
        return "accesses";
    }

    @GetMapping("/reservations")
    public String reservations(Model model) {
        model.addAttribute("title", "Prenotazioni");
        return "reservations";
    }

    @GetMapping("/payments")
    public String payments(Model model) {
        model.addAttribute("title", "Incassi");
        return "payments";
    }

    @GetMapping("/subscriptions")
    public String subscriptions(Model model) {
        model.addAttribute("title", "Abbonamenti");
        return "subscriptions";
    }

    @GetMapping("/emails")
    public String emails(Model model) {
        model.addAttribute("title", "Invio Email");
        return "emails";
    }

    @GetMapping("/reports")
    public String reports(Model model) {
        model.addAttribute("title", "Report");
        return "reports";
    }

    @GetMapping("/activity")
    public String activity(Model model) {
        model.addAttribute("title", "Attività");
        return "activity";
    }

    @GetMapping("/settings")
    public String settings(Model model) {
        model.addAttribute("title", "Impostazioni");
        return "settings";
    }
}
