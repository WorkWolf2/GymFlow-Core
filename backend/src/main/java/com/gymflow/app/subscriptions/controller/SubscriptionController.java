package com.gymflow.app.subscriptions.controller;


import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.subscriptions.dto.SubscriptionPaidRequest;
import com.gymflow.app.subscriptions.dto.SubscriptionRequest;
import com.gymflow.app.subscriptions.dto.SubscriptionUpdateRequest;
import com.gymflow.app.subscriptions.dto.SubscriptionResponse;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.shared.service.RealtimeEventService;
import com.gymflow.app.subscriptions.service.SubscriptionService;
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
@RequestMapping("/api/subscriptions")
@RequiredArgsConstructor
public class SubscriptionController {

    private final SubscriptionService subscriptionService;
    private final RealtimeEventService realtimeEventService;

    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SUBSCRIPTION_WRITE')")
    public ResponseEntity<SubscriptionResponse> create(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @Valid @RequestBody SubscriptionRequest request
    ) {
        Subscription subscription = subscriptionService.create(request);
        realtimeEventService.publish(userDetails.getGymId(), "SUBSCRIPTION", "CREATED", subscription.getId());
        realtimeEventService.publish(userDetails.getGymId(), "DASHBOARD", "UPDATED", subscription.getId());
        return ResponseEntity.status(HttpStatus.CREATED).body(subscriptionService.toResponse(subscription));
    }

    @GetMapping("/user/{userId}")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('SUBSCRIPTION_READ', 'USER_READ')")
    public ResponseEntity<List<SubscriptionResponse>> listByUser(@PathVariable UUID userId) {
        return ResponseEntity.ok(subscriptionService.listByUser(userId).stream().map(subscriptionService::toResponse).toList());
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SUBSCRIPTION_WRITE')")
    public ResponseEntity<SubscriptionResponse> update(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id,
        @Valid @RequestBody SubscriptionUpdateRequest request
    ) {
        Subscription subscription = subscriptionService.update(id, request);
        realtimeEventService.publish(userDetails.getGymId(), "SUBSCRIPTION", "UPDATED", subscription.getId());
        realtimeEventService.publish(userDetails.getGymId(), "PAYMENT", "UPDATED", subscription.getId());
        realtimeEventService.publish(userDetails.getGymId(), "DASHBOARD", "UPDATED", subscription.getId());
        return ResponseEntity.ok(subscriptionService.toResponse(subscription));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SUBSCRIPTION_WRITE')")
    public ResponseEntity<Void> delete(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id,
        @RequestParam(value = "deletePayment", defaultValue = "false") boolean deletePayment
    ) {
        subscriptionService.delete(id, deletePayment);
        realtimeEventService.publish(userDetails.getGymId(), "SUBSCRIPTION", "DELETED", id);
        if (deletePayment) {
            realtimeEventService.publish(userDetails.getGymId(), "PAYMENT", "DELETED", id);
        }
        realtimeEventService.publish(userDetails.getGymId(), "DASHBOARD", "UPDATED", id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/stop-and-go")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SUBSCRIPTION_WRITE')")
    public ResponseEntity<SubscriptionResponse> applyStopAndGo(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id,
        @RequestBody(required = false) com.gymflow.app.subscriptions.dto.StopAndGoRequest request
    ) {
        Subscription subscription = subscriptionService.applyStopAndGo(id, request);
        realtimeEventService.publish(userDetails.getGymId(), "SUBSCRIPTION", "UPDATED", subscription.getId());
        realtimeEventService.publish(userDetails.getGymId(), "DASHBOARD", "UPDATED", subscription.getId());
        return ResponseEntity.ok(subscriptionService.toResponse(subscription));
    }

    @PatchMapping("/{id}/paid")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SUBSCRIPTION_WRITE')")
    public ResponseEntity<SubscriptionResponse> updatePaidStatus(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id,
        @Valid @RequestBody SubscriptionPaidRequest request
    ) {
        Subscription subscription = subscriptionService.updatePaidStatus(id, request.paid(), request.paymentMethod());
        realtimeEventService.publish(userDetails.getGymId(), "SUBSCRIPTION", "UPDATED", subscription.getId());
        realtimeEventService.publish(userDetails.getGymId(), "PAYMENT", "UPDATED", subscription.getId());
        realtimeEventService.publish(userDetails.getGymId(), "DASHBOARD", "UPDATED", subscription.getId());
        return ResponseEntity.ok(subscriptionService.toResponse(subscription));
    }
}

