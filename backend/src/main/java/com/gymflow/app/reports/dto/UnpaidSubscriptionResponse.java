package com.gymflow.app.reports.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record UnpaidSubscriptionResponse(
    UUID subscriptionId,
    UUID userId,
    String userFullName,
    String subscriptionName,
    BigDecimal price,
    LocalDate startDate,
    LocalDate endDate
) {}
