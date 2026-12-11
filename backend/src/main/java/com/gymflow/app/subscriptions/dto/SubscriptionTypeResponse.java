package com.gymflow.app.subscriptions.dto;

import com.gymflow.app.courses.entity.Course;
import com.gymflow.app.subscriptions.entity.SubscriptionType;
import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record SubscriptionTypeResponse(
    UUID id,
    String name,
    SubscriptionTypeEnum type,
    BigDecimal defaultPrice,
    Integer validityDays,
    LocalDate forcedExpiry,
    Integer totalEntries,
    String description,
    String color,
    boolean active,
    UUID courseId,
    String courseName,
    String courseColor
) {
    public static SubscriptionTypeResponse from(SubscriptionType type) {
        Course rawCourse = type.getCourse();
        Course course = (rawCourse != null && rawCourse.getDeletedAt() == null) ? rawCourse : null;
        return new SubscriptionTypeResponse(
            type.getId(),
            type.getName(),
            type.getType(),
            type.getBasePrice(),
            type.getValidityDays(),
            type.getForcedExpiry(),
            type.getTotalEntries(),
            type.getDescription(),
            type.getColor(),
            type.isActive(),
            course != null ? course.getId() : null,
            course != null ? course.getName() : null,
            course != null ? course.getColor() : null
        );
    }
}
