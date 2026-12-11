package com.gymflow.app.platform.controller;

import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;

@Controller
@RequestMapping("/platform")
public class PlatformWebController {

    @GetMapping("/login")
    public String login(Model model) {
        model.addAttribute("title", "Platform Login");
        return "platform/login";
    }

    @GetMapping({"", "/", "/tenants"})
    public String tenants(Model model) {
        model.addAttribute("title", "Gestione Palestre");
        return "platform/tenants";
    }

    @GetMapping("/plans")
    public String plans(Model model) {
        model.addAttribute("title", "Piani Commerciali");
        return "platform/plans";
    }

    @GetMapping("/usage")
    public String usage(Model model) {
        model.addAttribute("title", "Uso Piattaforma");
        return "platform/usage";
    }
}
