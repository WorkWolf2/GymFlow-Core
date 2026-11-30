package com.gymflow.app.shared.dto;

public record MunicipalityLookupResponse(
    String cadastralCode,
    String name,
    String province
) {}
