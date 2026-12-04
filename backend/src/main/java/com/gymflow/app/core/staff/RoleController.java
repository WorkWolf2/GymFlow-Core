package com.gymflow.app.core.staff;

import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.staff.dto.PermissionResponse;
import com.gymflow.app.core.staff.dto.RoleRequest;
import com.gymflow.app.core.staff.dto.RoleResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/roles")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN') or hasAuthority('ROLE_ADMIN')")
public class RoleController {

    private final RoleService roleService;

    @GetMapping
    public ResponseEntity<List<RoleResponse>> list(@AuthenticationPrincipal StaffUserDetails userDetails) {
        return ResponseEntity.ok(roleService.listAvailableForGym(userDetails.getGymId()));
    }

    @GetMapping("/permissions")
    public ResponseEntity<List<PermissionResponse>> listPermissions() {
        return ResponseEntity.ok(roleService.listPermissionsCatalog());
    }

    @PostMapping
    public ResponseEntity<RoleResponse> create(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @Valid @RequestBody RoleRequest request
    ) {
        RoleResponse created = roleService.createCustomRole(userDetails.getGymId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    public ResponseEntity<RoleResponse> update(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable Long id,
        @Valid @RequestBody RoleRequest request
    ) {
        return ResponseEntity.ok(roleService.updateCustomRole(id, userDetails.getGymId(), request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable Long id
    ) {
        roleService.deleteCustomRole(id, userDetails.getGymId());
        return ResponseEntity.noContent().build();
    }
}
