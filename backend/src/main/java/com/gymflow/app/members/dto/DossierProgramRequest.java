package com.gymflow.app.members.dto;

import java.time.LocalDate;

public record DossierProgramRequest(
    LocalDate startDate,
    LocalDate reviewDate,
    String changesMade,
    String coachName
) {}
