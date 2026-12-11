package com.gymflow.app.shared.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Forwards all client-side React Router paths to the compiled Vite SPA entrypoint.
 */
@Controller
public class SpaFallbackController {

    @GetMapping({
        "/",
        "/login",
        "/change-password",
        "/onboarding",
        "/suspended",
        "/license-expired",
        "/feature-locked",
        "/dashboard",
        "/clients",
        "/clients/**",
        "/subscriptions",
        "/courses",
        "/payments",
        "/accesses",
        "/reservations",
        "/emails",
        "/reports",
        "/activity",
        "/settings",
        "/prenota",
        "/prenota/**",
        "/p/*/prenota",
        "/booking",
        "/booking/**",
        "/public/reservations",
        "/platform",
        "/platform/**"
    })
    public String forwardSpa() {
        return "forward:/index.html";
    }
}
