package com.gymflow.app.files.controller;

import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.files.service.FileStorageService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.InputStream;
import java.net.URLConnection;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/files")
@RequiredArgsConstructor
@Slf4j
public class FileController {

    private final FileStorageService fileStorageService;
    private final UserRepository userRepository;

    @GetMapping("/download")
    public ResponseEntity<?> download(
        @RequestParam String path,
        @RequestParam(required = false) Long expires,
        @RequestParam(required = false) String sig,
        Authentication authentication
    ) {
        // 1. Path traversal & security checks
        if (!isPathSafe(path)) {
            log.warn("Tentativo di path traversal o percorso file non consentito rilevato: {}", path);
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", "Bad Request", "message", "Percorso file non valido o non sicuro"));
        }

        // 2. Presigned signature authorization check
        boolean signatureAuthorized = false;
        if (expires != null && sig != null) {
            if (fileStorageService.isPresignedSignatureValid(path, expires, sig)) {
                signatureAuthorized = true;
            } else {
                log.warn("Tentativo di accesso con firma HMAC non valida o scaduta per file: {}", path);
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Forbidden", "message", "Link di download non valido o scaduto"));
            }
        }

        // 3. If no signature was provided, require valid session/JWT and verify tenant ownership
        if (!signatureAuthorized) {
            if (authentication == null || !authentication.isAuthenticated() || authentication instanceof AnonymousAuthenticationToken) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Unauthorized", "message", "Autenticazione richiesta per scaricare questo file"));
            }

            if (!hasTenantAccessToFile(authentication, path)) {
                log.warn("Accesso cross-tenant negato per l'utente '{}' sul file: {}", authentication.getName(), path);
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Forbidden", "message", "Non sei autorizzato ad accedere ai file di questo tenant"));
            }
        }

        // 4. Retrieve and stream the file
        try {
            InputStream is = fileStorageService.get(path);
            if (is == null) {
                return ResponseEntity.notFound().build();
            }

            String contentType = URLConnection.guessContentTypeFromName(path);
            if (contentType == null) {
                String lower = path.toLowerCase();
                if (lower.endsWith(".pdf")) {
                    contentType = "application/pdf";
                } else if (lower.endsWith(".png")) {
                    contentType = "image/png";
                } else if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
                    contentType = "image/jpeg";
                } else if (lower.endsWith(".webp")) {
                    contentType = "image/webp";
                } else {
                    contentType = MediaType.APPLICATION_OCTET_STREAM_VALUE;
                }
            }

            String filename = path.contains("/") ? path.substring(path.lastIndexOf('/') + 1) : path;
            if (filename.startsWith("local:")) {
                filename = filename.substring(6);
                if (filename.contains("/")) {
                    filename = filename.substring(filename.lastIndexOf('/') + 1);
                }
            }

            return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + filename + "\"")
                .contentType(MediaType.parseMediaType(contentType))
                .body(new InputStreamResource(is));

        } catch (Exception e) {
            log.error("Errore durante il recupero del file: {}", path, e);
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping("/presigned-url")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> getPresignedUrl(@RequestParam String path, Authentication authentication) {
        if (!isPathSafe(path)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Bad Request", "message", "Percorso non valido"));
        }
        if (!hasTenantAccessToFile(authentication, path)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", "Forbidden", "message", "Non autorizzato per questo tenant"));
        }
        String presignedUrl = fileStorageService.getPresignedUrl(path);
        return ResponseEntity.ok(Map.of("url", presignedUrl));
    }

    private boolean isPathSafe(String path) {
        if (path == null || path.isBlank()) return false;
        String clean = path.startsWith("local:") ? path.substring(6) : path;
        if (clean.contains("..") || clean.contains("\\") || clean.startsWith("/")) {
            return false;
        }
        return clean.matches("^[a-zA-Z0-9_\\-./]+$");
    }

    private boolean hasTenantAccessToFile(Authentication authentication, String path) {
        // Platform admin can access files across all gyms
        if (authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_PLATFORM_ADMIN"))) {
            return true;
        }

        if (!(authentication.getPrincipal() instanceof StaffUserDetails userDetails)) {
            return false;
        }

        UUID staffGymId = userDetails.getGymId();
        if (staffGymId == null) {
            return false;
        }

        String clean = path.startsWith("local:") ? path.substring(6) : path;
        String[] parts = clean.split("/");
        if (parts.length < 2) {
            return false;
        }

        String prefix = parts[0];
        String identifier = parts[1];

        // 0. Tenant-prefixed objects: gyms/{gymId}/{category}/...
        if ("gyms".equalsIgnoreCase(prefix)) {
            try {
                UUID gymIdFromPath = UUID.fromString(identifier);
                return staffGymId.equals(gymIdFromPath);
            } catch (IllegalArgumentException e) {
                return false;
            }
        }

        // 1. Receipts: receipts/{gymId}/{year}/...
        if ("receipts".equalsIgnoreCase(prefix)) {
            try {
                UUID gymIdFromPath = UUID.fromString(identifier);
                return staffGymId.equals(gymIdFromPath);
            } catch (IllegalArgumentException e) {
                return false;
            }
        }

        // 2. User-specific files: {prefix}/{userId}/...
        if ("dossiers".equalsIgnoreCase(prefix) ||
            "avatars".equalsIgnoreCase(prefix) ||
            "signatures".equalsIgnoreCase(prefix) ||
            "documents".equalsIgnoreCase(prefix) ||
            "certificates".equalsIgnoreCase(prefix)) {
            try {
                UUID userIdFromPath = UUID.fromString(identifier);
                return userRepository.findById(userIdFromPath)
                    .map(u -> u.getGym() != null && staffGymId.equals(u.getGym().getId()))
                    .orElse(false);
            } catch (IllegalArgumentException e) {
                return false;
            }
        }

        // Deny unknown directory structures by default
        return false;
    }
}
