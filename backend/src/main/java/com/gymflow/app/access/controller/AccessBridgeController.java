package com.gymflow.app.access.controller;

import com.gymflow.app.access.dto.AccessBridgeRequest;
import com.gymflow.app.access.dto.AccessBridgeResponse;
import com.gymflow.app.access.service.AccessService;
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
        if (!accessService.isValidBridgeApiKey(apiKey)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid bridge key");
        }

        return ResponseEntity.ok(accessService.validateBridge(request));
    }

    @GetMapping("/cards")
    public ResponseEntity<List<Map<String, Object>>> getCards(
        @RequestHeader(value = "X-Access-Bridge-Key", required = false) String apiKey,
        @RequestParam(value = "gymId", required = false) UUID gymId
    ) {
        if (!accessService.isValidBridgeApiKey(apiKey)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid bridge key");
        }

        UUID targetGymId = gymId != null ? gymId : UUID.fromString(accessService.getDefaultGymId());
        return ResponseEntity.ok(accessService.getCardsForBridgeSync(targetGymId));
    }
}
