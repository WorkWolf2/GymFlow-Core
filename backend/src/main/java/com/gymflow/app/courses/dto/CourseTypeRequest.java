package com.gymflow.app.courses.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CourseTypeRequest(
    @NotBlank @Size(max = 100) String name,
    @Size(max = 2000) String description,
    @Pattern(regexp = "^#[0-9a-fA-F]{6}$") String color,
    Boolean active
) {}
