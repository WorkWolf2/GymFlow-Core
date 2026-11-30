package com.gymflow.app.communications.dto;

import java.util.List;

public record BulkEmailResponse(
    int totalSent,
    int totalFailed,
    List<String> errors
) {}
