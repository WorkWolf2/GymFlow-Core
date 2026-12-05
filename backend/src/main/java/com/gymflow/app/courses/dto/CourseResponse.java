package com.gymflow.app.courses.dto;

import com.gymflow.app.courses.entity.Course;
import com.gymflow.app.courses.entity.CourseType;

import java.util.UUID;

public record CourseResponse(
    UUID id,
    UUID courseTypeId,
    String courseTypeName,
    String courseTypeColor,
    String name,
    String description,
    String instructorName,
    Integer maxParticipants,
    String color,
    boolean active
) {
    public static CourseResponse from(Course entity) {
        CourseType ct = entity.getCourseType();
        return new CourseResponse(
            entity.getId(),
            ct != null ? ct.getId() : null,
            ct != null ? ct.getName() : null,
            ct != null ? ct.getColor() : null,
            entity.getName(),
            entity.getDescription(),
            entity.getInstructorName(),
            entity.getMaxParticipants(),
            entity.getColor(),
            entity.isActive()
        );
    }
}
