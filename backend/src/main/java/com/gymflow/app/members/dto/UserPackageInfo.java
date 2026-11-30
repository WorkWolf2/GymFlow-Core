package com.gymflow.app.members.dto;

import java.time.LocalDate;
import java.util.UUID;

public record UserPackageInfo(
    UUID id,
    String name,
    String color,
    LocalDate startDate,
    LocalDate endDate,
    Integer totalEntries,
    Integer remainingEntries
) {}
