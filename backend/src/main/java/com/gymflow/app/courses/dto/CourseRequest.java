package com.gymflow.app.courses.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record CourseRequest(
    @NotNull UUID courseTypeId,
    @NotBlank @Size(max = 120) String name,
    @Size(max = 2000) String description,
    @Size(max = 120) String instructorName,
    @Min(1) Integer maxParticipants,
    @Pattern(regexp = "^#[0-9a-fA-F]{6}$") String color,
    Boolean active
) {}
