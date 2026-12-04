package com.gymflow.app.core.staff.dto;

import com.gymflow.app.core.staff.Permission;

public record PermissionResponse(
    Long id,
    String name,
    String module,
    String label,
    String description
) {
    public static PermissionResponse from(Permission permission) {
        return new PermissionResponse(
            permission.getId(),
            permission.getName(),
            permission.getModule(),
            permission.getLabel(),
            permission.getDescription()
        );
    }
}
