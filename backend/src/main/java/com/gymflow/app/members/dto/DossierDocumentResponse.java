package com.gymflow.app.members.dto;
import java.time.LocalDateTime; import java.util.UUID;
public record DossierDocumentResponse(UUID id, String name, String url, String description, LocalDateTime uploadedAt) {}
