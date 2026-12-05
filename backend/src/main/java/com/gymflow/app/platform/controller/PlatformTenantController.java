package com.gymflow.app.platform.controller;

import com.gymflow.app.platform.auth.PlatformUserDetails;
import com.gymflow.app.platform.entity.TenantPlan;
import com.gymflow.app.platform.service.PlatformTenantService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/platform")
@PreAuthorize("hasRole('PLATFORM_ADMIN')")
@RequiredArgsConstructor
public class PlatformTenantController {

    private final PlatformTenantService platformTenantService;

    @GetMapping("/tenants")
    public ResponseEntity<List<Map<String, Object>>> listTenants() {
        return ResponseEntity.ok(platformTenantService.listTenants());
    }

    @PostMapping("/tenants")
    public ResponseEntity<Map<String, Object>> createTenant(
        @RequestBody PlatformTenantService.CreateTenantRequest request,
        @AuthenticationPrincipal PlatformUserDetails admin
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(platformTenantService.provisionTenant(request, admin != null ? admin.getAdminId() : null));
    }

    @PostMapping("/tenants/{gymId}/extend")
    public ResponseEntity<Map<String, Object>> extendLicense(
        @PathVariable UUID gymId,
        @RequestBody PlatformTenantService.ExtendLicenseRequest request,
        @AuthenticationPrincipal PlatformUserDetails admin
    ) {
        return ResponseEntity.ok(
            platformTenantService.extendLicense(gymId, request, admin != null ? admin.getAdminId() : null)
        );
    }

    @PostMapping("/tenants/{gymId}/plan")
    public ResponseEntity<Map<String, Object>> changePlan(
        @PathVariable UUID gymId,
        @Valid @RequestBody PlatformTenantService.ChangePlanRequest body,
        @AuthenticationPrincipal PlatformUserDetails admin
    ) {
        return ResponseEntity.ok(
            platformTenantService.changePlan(gymId, body.planCode(), admin != null ? admin.getAdminId() : null)
        );
    }

    @PostMapping("/tenants/{gymId}/reset-password")
    public ResponseEntity<Map<String, Object>> resetAdminPassword(
        @PathVariable UUID gymId,
        @Valid @RequestBody PlatformTenantService.ResetAdminPasswordRequest body,
        @AuthenticationPrincipal PlatformUserDetails admin
    ) {
        return ResponseEntity.ok(
            platformTenantService.resetTenantAdminPassword(gymId, body, admin != null ? admin.getAdminId() : null)
        );
    }

    @PostMapping("/tenants/{gymId}/suspend")
    public ResponseEntity<Void> suspendTenant(
        @PathVariable UUID gymId,
        @RequestBody(required = false) Map<String, String> body,
        @AuthenticationPrincipal PlatformUserDetails admin
    ) {
        String reason = body != null ? body.get("reason") : null;
        platformTenantService.suspendTenant(gymId, reason, admin != null ? admin.getAdminId() : null);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/tenants/{gymId}/activate")
    public ResponseEntity<Void> activateTenant(
        @PathVariable UUID gymId,
        @AuthenticationPrincipal PlatformUserDetails admin
    ) {
        platformTenantService.activateTenant(gymId, admin != null ? admin.getAdminId() : null);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/plans")
    public ResponseEntity<List<TenantPlan>> listPlans() {
        return ResponseEntity.ok(platformTenantService.listPlans());
    }

    @PostMapping("/plans")
    public ResponseEntity<TenantPlan> createPlan(
        @Valid @RequestBody PlatformTenantService.CreatePlanRequest request,
        @AuthenticationPrincipal PlatformUserDetails admin
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(platformTenantService.createPlan(request, admin != null ? admin.getAdminId() : null));
    }

    @PutMapping("/plans/{planId}")
    public ResponseEntity<TenantPlan> updatePlan(
        @PathVariable UUID planId,
        @RequestBody PlatformTenantService.UpdatePlanRequest request,
        @AuthenticationPrincipal PlatformUserDetails admin
    ) {
        return ResponseEntity.ok(
            platformTenantService.updatePlan(planId, request, admin != null ? admin.getAdminId() : null)
        );
    }

    @GetMapping("/usage")
    public ResponseEntity<Map<String, Object>> usage() {
        return ResponseEntity.ok(platformTenantService.getUsageSummary());
    }

    @GetMapping("/tenants/{gymId}/export")
    public ResponseEntity<byte[]> exportTenant(
        @PathVariable UUID gymId,
        @AuthenticationPrincipal PlatformUserDetails admin
    ) {
        byte[] zip = platformTenantService.exportTenantZip(gymId, admin != null ? admin.getAdminId() : null);
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"tenant-" + gymId + "-gdpr-export.zip\"")
            .contentType(MediaType.APPLICATION_OCTET_STREAM)
            .body(zip);
    }

    @DeleteMapping("/tenants/{gymId}/purge")
    public ResponseEntity<Void> purgeTenant(
        @PathVariable UUID gymId,
        @RequestParam String confirmSlug,
        @AuthenticationPrincipal PlatformUserDetails admin
    ) {
        platformTenantService.purgeTenant(gymId, confirmSlug, admin != null ? admin.getAdminId() : null);
        return ResponseEntity.noContent().build();
    }
}
