package com.gymflow.app.subscriptions.dto;

import com.gymflow.app.payments.entity.PaymentMethod;
import jakarta.validation.constraints.NotNull;

public record SubscriptionPaidRequest(
    @NotNull Boolean paid,
    PaymentMethod paymentMethod
) {}
