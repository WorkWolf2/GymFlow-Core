package com.gymflow.app.subscriptions.dto;

import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record SubscriptionTypeRequest(
    @NotBlank String name,
    SubscriptionTypeEnum type,
    @DecimalMin("0.00") BigDecimal defaultPrice,
    Integer validityDays,
    LocalDate forcedExpiry,
    Integer totalEntries,
    String description,
    String color,
    Boolean active,
    UUID courseId
) {}
