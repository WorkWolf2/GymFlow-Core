package com.gymflow.app.core.staff.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.Set;

public record RoleRequest(
    @NotBlank(message = "Il nome del ruolo è obbligatorio")
    @Size(max = 50, message = "Il nome del ruolo non può superare 50 caratteri")
    String name,

    @Size(max = 255, message = "La descrizione non può superare 255 caratteri")
    String description,

    @NotEmpty(message = "Seleziona almeno un permesso")
    Set<String> permissions
) {}
