package com.gymflow.app.members.dto;

import com.gymflow.app.members.entity.ExperienceLevel;
import java.math.BigDecimal;

public record DossierProfileRequest(
    String mainGoal,
    String secondaryGoals,
    ExperienceLevel experienceLevel,
    BigDecimal initialWeight,
    BigDecimal initialHeight,
    String initialMeasurements,
    String initialAssessment,
    String initialLimitations
) {}
