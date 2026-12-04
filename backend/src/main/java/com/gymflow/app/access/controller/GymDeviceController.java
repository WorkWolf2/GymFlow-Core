package com.gymflow.app.access.controller;

import com.gymflow.app.access.service.GymDeviceService;
import com.gymflow.app.core.auth.StaffUserDetails;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/gym/devices")
@RequiredArgsConstructor
public class GymDeviceController {

    private final GymDeviceService gymDeviceService;

    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SETTINGS_WRITE') or hasAuthority('ACCESS_READ')")
    public ResponseEntity<List<GymDeviceService.DeviceSummary>> list(@AuthenticationPrincipal StaffUserDetails staff) {
        return ResponseEntity.ok(gymDeviceService.listByGym(staff.getGymId()));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SETTINGS_WRITE')")
    public ResponseEntity<GymDeviceService.CreatedDevice> create(
        @AuthenticationPrincipal StaffUserDetails staff,
        @Valid @RequestBody CreateDeviceRequest request
    ) {
        return ResponseEntity.ok(gymDeviceService.create(staff.getGymId(), request.deviceName(), request.deviceType()));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SETTINGS_WRITE')")
    public ResponseEntity<Void> revoke(
        @AuthenticationPrincipal StaffUserDetails staff,
        @PathVariable UUID id
    ) {
        gymDeviceService.revoke(staff.getGymId(), id);
        return ResponseEntity.noContent().build();
    }

    public record CreateDeviceRequest(
        @NotBlank @Size(max = 100) String deviceName,
        @Size(max = 30) String deviceType
    ) {}
}
