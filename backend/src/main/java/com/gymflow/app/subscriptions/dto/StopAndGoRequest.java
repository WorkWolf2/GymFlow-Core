package com.gymflow.app.subscriptions.dto;

import com.gymflow.app.payments.entity.PaymentMethod;
import java.time.LocalDate;

public record StopAndGoRequest(
    LocalDate startDate,
    PaymentMethod paymentMethod
) {}
