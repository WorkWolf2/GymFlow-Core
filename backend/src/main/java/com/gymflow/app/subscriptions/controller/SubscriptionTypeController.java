package com.gymflow.app.subscriptions.controller;

import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;
import com.gymflow.app.subscriptions.dto.SubscriptionTypeRequest;
import com.gymflow.app.subscriptions.dto.SubscriptionTypeResponse;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.subscriptions.service.SubscriptionTypeService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/subscription-types")
@RequiredArgsConstructor
public class SubscriptionTypeController {

    private final SubscriptionTypeService subscriptionTypeService;

    @GetMapping
    @PreAuthorize("hasAuthority('SUBSCRIPTION_READ') or hasAuthority('USER_READ')")
    public ResponseEntity<List<SubscriptionTypeResponse>> list(
        @AuthenticationPrincipal StaffUserDetails user,
        @RequestParam(required = false) SubscriptionTypeEnum type
    ) {
        return ResponseEntity.ok(subscriptionTypeService.list(user.getGymId(), type));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('SUBSCRIPTION_READ')")
    public ResponseEntity<SubscriptionTypeResponse> getById(
        @AuthenticationPrincipal StaffUserDetails user,
        @PathVariable UUID id
    ) {
        return ResponseEntity.ok(subscriptionTypeService.getById(id, user.getGymId()));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('SUBSCRIPTION_WRITE')")
    public ResponseEntity<SubscriptionTypeResponse> create(
        @AuthenticationPrincipal StaffUserDetails user,
        @Valid @RequestBody SubscriptionTypeRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(subscriptionTypeService.create(user.getGymId(), request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('SUBSCRIPTION_WRITE')")
    public ResponseEntity<SubscriptionTypeResponse> update(
        @AuthenticationPrincipal StaffUserDetails user,
        @PathVariable UUID id,
        @Valid @RequestBody SubscriptionTypeRequest request
    ) {
        return ResponseEntity.ok(subscriptionTypeService.update(id, user.getGymId(), request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('SUBSCRIPTION_WRITE')")
    public ResponseEntity<Void> delete(
        @AuthenticationPrincipal StaffUserDetails user,
        @PathVariable UUID id
    ) {
        subscriptionTypeService.delete(id, user.getGymId());
        return ResponseEntity.noContent().build();
    }
}
