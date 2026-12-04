package com.gymflow.app.core.audit;

import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.audit.dto.AuditLogResponse;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.core.auth.StaffUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/activity")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN') or hasAuthority('AUDIT_READ')")
public class AuditLogController {

    private final AuditLogRepository auditLogRepository;
    private final StaffUserRepository staffUserRepository;

    @GetMapping
    public ResponseEntity<Page<AuditLogResponse>> list(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @PageableDefault(size = 20) Pageable pageable
    ) {
        Pageable cleanPageable = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize());
        Map<UUID, String> staffNames = staffNames(userDetails.getGymId());
        Page<AuditLogResponse> logs = auditLogRepository
            .findByGymId(userDetails.getGymId(), cleanPageable)
            .map(log -> toResponse(log, staffNames));
        return ResponseEntity.ok(logs);
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> exportCsv(@AuthenticationPrincipal StaffUserDetails userDetails) {
        UUID gymId = userDetails.getGymId();
        Map<UUID, String> staffNames = staffNames(gymId);
        Page<AuditLog> page = auditLogRepository.findByGymId(gymId, PageRequest.of(0, 5000));

        StringBuilder sb = new StringBuilder("id,created_at,staff,action,entity_type,entity_id,ip_address\n");
        for (AuditLog entry : page.getContent()) {
            String staff = entry.getStaffUserId() == null ? "Sistema" : staffNames.getOrDefault(entry.getStaffUserId(), "Staff");
            sb.append(entry.getId()).append(',')
              .append(csvEscape(String.valueOf(entry.getCreatedAt()))).append(',')
              .append(csvEscape(staff)).append(',')
              .append(csvEscape(entry.getAction())).append(',')
              .append(csvEscape(entry.getEntityType())).append(',')
              .append(csvEscape(entry.getEntityId())).append(',')
              .append(csvEscape(entry.getIpAddress())).append('\n');
        }

        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"audit-logs.csv\"")
            .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
            .body(sb.toString().getBytes(StandardCharsets.UTF_8));
    }

    private String csvEscape(String value) {
        if (value == null) return "";
        String escaped = value.replace("\"", "\"\"");
        return "\"" + escaped + "\"";
    }

    private Map<UUID, String> staffNames(UUID gymId) {
        if (gymId == null) return Map.of();
        return staffUserRepository.findByGymId(gymId).stream()
            .filter(s -> s.getId() != null)
            .collect(Collectors.toMap(
                StaffUser::getId,
                s -> s.getFullName() != null ? s.getFullName() : "Staff",
                (existing, replacement) -> existing
            ));
    }

    private AuditLogResponse toResponse(com.gymflow.app.core.audit.AuditLog log,
                                        Map<UUID, String> staffNames) {
        String staffName = log.getStaffUserId() == null
            ? "Account non disponibile"
            : staffNames.getOrDefault(log.getStaffUserId(), "Account rimosso");
        return new AuditLogResponse(
            log.getId(), staffName, log.getAction(), log.getEntityType(), log.getEntityId(),
            log.getOldValue(), log.getNewValue(), log.getCreatedAt()
        );
    }
}
