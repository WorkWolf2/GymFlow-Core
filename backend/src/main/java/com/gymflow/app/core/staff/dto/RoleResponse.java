package com.gymflow.app.core.staff.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.gymflow.app.core.staff.Permission;
import com.gymflow.app.core.staff.Role;

import java.util.List;

public record RoleResponse(
    Long id,
    String name,
    String description,
    @JsonProperty("isSystem") boolean isSystem,
    List<String> permissions,
    long assignedUsersCount
) {
    public static RoleResponse from(Role role, long assignedUsersCount) {
        List<String> permissionNames = role.getPermissions() == null
            ? List.of()
            : role.getPermissions().stream()
                .map(Permission::getName)
                .sorted()
                .toList();
        return new RoleResponse(
            role.getId(),
            role.getName(),
            role.getDescription(),
            role.isSystem(),
            permissionNames,
            assignedUsersCount
        );
    }
}
