package com.gymflow.app.members.controller;

import com.gymflow.app.members.dto.UserRequest;
import com.gymflow.app.members.dto.UserResponse;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.members.service.ClientImportService;
import com.gymflow.app.members.service.ClientSheetPdfService;
import com.gymflow.app.members.service.GdprExportService;
import com.gymflow.app.shared.service.RealtimeEventService;
import com.gymflow.app.members.service.UserService;
import com.lowagie.text.DocumentException;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;
    private final ClientSheetPdfService clientSheetPdfService;
    private final GdprExportService gdprExportService;
    private final RealtimeEventService realtimeEventService;
    private final ClientImportService clientImportService;

    @PostMapping("/import")
    @PreAuthorize("hasAuthority('USER_WRITE')")
    public ResponseEntity<ClientImportService.ImportResult> importCsv(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @RequestParam("file") MultipartFile file,
        @RequestParam(defaultValue = "true") boolean dryRun
    ) throws IOException {
        return ResponseEntity.ok(clientImportService.importCsv(userDetails.getGymId(), file, dryRun));
    }

    @GetMapping
    @PreAuthorize("hasAuthority('USER_READ')")
    public ResponseEntity<Page<UserResponse>> list(
        @RequestParam(required = false) String search,
        @RequestParam(required = false) Boolean withoutNfc,
        @RequestParam(required = false) String status,
        @PageableDefault(size = 10, sort = "lastName") Pageable pageable
    ) {
        return ResponseEntity.ok(userService.list(search, withoutNfc, status, pageable));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('USER_WRITE')")
    public ResponseEntity<UserResponse> create(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @Valid @RequestBody UserRequest request
    ) {
        UserResponse response = userService.create(request);
        realtimeEventService.publish(userDetails.getGymId(), "USER", "CREATED", response.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('USER_READ')")
    public ResponseEntity<UserResponse> getById(@PathVariable UUID id) {
        return ResponseEntity.ok(userService.getById(id));
    }

    @GetMapping("/{id}/sheet/pdf")
    @PreAuthorize("hasAuthority('USER_READ')")
    public void downloadClientSheetPdf(@PathVariable UUID id, HttpServletResponse response)
        throws IOException, DocumentException {
        clientSheetPdfService.generatePdf(id, response);
    }

    @GetMapping("/{id}/export")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('USER_READ')")
    public ResponseEntity<StreamingResponseBody> exportMemberData(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id
    ) {
        GdprExportService.PreparedExport plan = gdprExportService.prepareExport(id, userDetails.getGymId());
        String safeFilename = plan.filename().replaceAll("[^a-zA-Z0-9._-]", "_");
        StreamingResponseBody body = outputStream -> gdprExportService.writeZip(plan, outputStream);
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType("application/zip"))
            .header(HttpHeaders.CONTENT_DISPOSITION,
                ContentDisposition.attachment().filename(safeFilename).build().toString())
            .body(body);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('USER_WRITE')")
    public ResponseEntity<UserResponse> update(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id,
        @Valid @RequestBody UserRequest request
    ) {
        UserResponse response = userService.update(id, request);
        realtimeEventService.publish(userDetails.getGymId(), "USER", "UPDATED", id);
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('USER_DELETE')")
    public ResponseEntity<Void> delete(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id
    ) {
        userService.delete(id);
        realtimeEventService.publish(userDetails.getGymId(), "USER", "DELETED", id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/avatar")
    @PreAuthorize("hasAuthority('USER_WRITE')")
    public ResponseEntity<UserResponse> uploadAvatar(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id,
        @RequestParam("file") MultipartFile file
    ) {
        UserResponse response = userService.uploadAvatar(id, file);
        realtimeEventService.publish(userDetails.getGymId(), "USER", "AVATAR_UPDATED", id);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/signature")
    @PreAuthorize("hasAuthority('USER_WRITE')")
    public ResponseEntity<UserResponse> saveSignature(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id,
        @RequestParam("file") MultipartFile file
    ) {
        UserResponse response = userService.saveSignature(id, file);
        realtimeEventService.publish(userDetails.getGymId(), "USER", "SIGNATURE_UPDATED", id);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/documents")
    @PreAuthorize("hasAuthority('USER_WRITE')")
    public ResponseEntity<UserResponse> uploadDocuments(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id,
        @RequestParam(value = "docFront", required = false) MultipartFile docFront,
        @RequestParam(value = "docBack", required = false) MultipartFile docBack
    ) {
        UserResponse response = userService.uploadDocuments(id, docFront, docBack);
        realtimeEventService.publish(userDetails.getGymId(), "USER", "DOCUMENTS_UPDATED", id);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/certificate")
    @PreAuthorize("hasAuthority('USER_WRITE')")
    public ResponseEntity<UserResponse> saveCertificate(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PathVariable UUID id,
        @RequestParam(value = "file", required = false) MultipartFile file,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate issuedDate,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate expiryDate,
        @RequestParam(required = false) String notes
    ) {
        UserResponse response = userService.saveCertificate(id, file, issuedDate, expiryDate, notes);
        realtimeEventService.publish(userDetails.getGymId(), "USER", "CERTIFICATE_UPDATED", id);
        realtimeEventService.publish(userDetails.getGymId(), "DASHBOARD", "UPDATED", id);
        return ResponseEntity.ok(response);
    }
}
