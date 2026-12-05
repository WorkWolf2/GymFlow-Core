package com.gymflow.app.courses.dto;

import com.gymflow.app.courses.entity.CourseType;

import java.util.UUID;

public record CourseTypeResponse(
    UUID id,
    String name,
    String description,
    String color,
    boolean active
) {
    public static CourseTypeResponse from(CourseType entity) {
        return new CourseTypeResponse(
            entity.getId(),
            entity.getName(),
            entity.getDescription(),
            entity.getColor(),
            entity.isActive()
        );
    }
}
