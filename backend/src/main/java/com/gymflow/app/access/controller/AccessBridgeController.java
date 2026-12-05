package com.gymflow.app.access.controller;

import com.gymflow.app.access.dto.AccessBridgeRequest;
import com.gymflow.app.access.dto.AccessBridgeResponse;
import com.gymflow.app.access.entity.GymDevice;
import com.gymflow.app.access.service.AccessService;
import com.gymflow.app.shared.tenant.TenantContext;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/access-bridge")
@RequiredArgsConstructor
public class AccessBridgeController {

    private final AccessService accessService;

    @PostMapping("/validate")
    public ResponseEntity<AccessBridgeResponse> validate(
        @RequestHeader(value = "X-Access-Bridge-Key", required = false) String apiKey,
        @Valid @RequestBody AccessBridgeRequest request
    ) {
        GymDevice device = authenticateDevice(apiKey);
        UUID deviceGymId = device.getGym().getId();
        return ResponseEntity.ok(TenantContext.callInTenant(deviceGymId,
            () -> accessService.validateBridge(request, deviceGymId)));
    }

    @GetMapping("/cards")
    public ResponseEntity<List<Map<String, Object>>> getCards(
        @RequestHeader(value = "X-Access-Bridge-Key", required = false) String apiKey,
        @RequestParam(value = "gymId", required = false) UUID gymId
    ) {
        GymDevice device = authenticateDevice(apiKey);
        UUID deviceGymId = device.getGym().getId();
        if (gymId != null && !gymId.equals(deviceGymId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Bridge key does not match requested gym");
        }
        return ResponseEntity.ok(TenantContext.callInTenant(deviceGymId,
            () -> accessService.getCardsForBridgeSync(deviceGymId)));
    }

    private GymDevice authenticateDevice(String apiKey) {
        return accessService.authenticateBridgeDevice(apiKey)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid bridge key"));
    }
}
