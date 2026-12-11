package com.gymflow.app.subscriptions.dto;

import com.gymflow.app.payments.entity.PaymentMethod;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record SubscriptionRequest(
    @NotNull UUID userId,
    @NotNull UUID subscriptionTypeId,
    @NotNull LocalDate startDate,
    LocalDate endDate,
    @NotNull @DecimalMin("0") BigDecimal price,
    @DecimalMin("0.00") BigDecimal discountAmount,
    PaymentMethod paymentMethod,
    String notes,
    Integer totalEntries,
    UUID courseId,
    Boolean paid
) {
    public SubscriptionRequest(
        UUID userId,
        UUID subscriptionTypeId,
        LocalDate startDate,
        LocalDate endDate,
        BigDecimal price,
        BigDecimal discountAmount,
        PaymentMethod paymentMethod,
        String notes,
        Integer totalEntries,
        UUID courseId
    ) {
        this(userId, subscriptionTypeId, startDate, endDate, price, discountAmount, paymentMethod, notes, totalEntries, courseId, true);
    }
}
