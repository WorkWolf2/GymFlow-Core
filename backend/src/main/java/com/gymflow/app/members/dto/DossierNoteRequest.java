package com.gymflow.app.members.dto;
import jakarta.validation.constraints.*;
public record DossierNoteRequest(@NotBlank @Size(max = 10000) String content) {}
