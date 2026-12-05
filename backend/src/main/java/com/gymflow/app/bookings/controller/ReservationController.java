package com.gymflow.app.bookings.controller;

import com.gymflow.app.bookings.dto.ReservationRequest;
import com.gymflow.app.bookings.dto.ReservationResponse;
import com.gymflow.app.bookings.dto.WeekReservationsResponse;
import com.gymflow.app.bookings.service.ReservationService;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.platform.service.EntitlementService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/reservations")
@RequiredArgsConstructor
public class ReservationController {

    private final ReservationService reservationService;

    @Autowired(required = false)
    private EntitlementService entitlementService;

    private void requireBookingFeature(StaffUserDetails userDetails) {
        if (entitlementService != null && userDetails != null) {
            entitlementService.requireFeature(userDetails.getGymId(), "PUBLIC_BOOKING");
        }
    }

    @GetMapping("/week")
    @PreAuthorize("hasAnyAuthority('USER_READ', 'ACCESS_READ')")
    public ResponseEntity<WeekReservationsResponse> getWeek(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate
    ) {
        requireBookingFeature(userDetails);
        return ResponseEntity.ok(reservationService.getWeek(startDate));
    }

    @GetMapping("/slot")
    @PreAuthorize("hasAnyAuthority('USER_READ', 'ACCESS_READ')")
    public ResponseEntity<List<ReservationResponse>> getSlot(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @RequestParam String timeSlot
    ) {
        requireBookingFeature(userDetails);
        return ResponseEntity.ok(reservationService.getSlot(date, timeSlot));
    }

    @PostMapping
    @PreAuthorize("hasAnyAuthority('USER_WRITE', 'ACCESS_READ')")
    public ResponseEntity<ReservationResponse> create(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @Valid @RequestBody ReservationRequest request
    ) {
        requireBookingFeature(userDetails);
        return ResponseEntity.status(HttpStatus.CREATED).body(reservationService.create(request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('USER_WRITE', 'ACCESS_READ')")
    public ResponseEntity<Void> delete(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id
    ) {
        requireBookingFeature(userDetails);
        reservationService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
