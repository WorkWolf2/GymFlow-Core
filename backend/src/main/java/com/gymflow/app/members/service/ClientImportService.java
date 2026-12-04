package com.gymflow.app.members.service;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymCounterService;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.platform.service.EntitlementService;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Bulk CSV member importer with dry-run validation and per-tenant quota checks.
 * Expected CSV columns (header optional): {@code firstName,lastName,email,phone,fiscalCode,birthDate,sex}.
 */
@Service
@RequiredArgsConstructor
public class ClientImportService {

    private final UserRepository userRepository;
    private final GymRepository gymRepository;
    private final GymCounterService gymCounterService;
    private final EntitlementService entitlementService;
    private final AuditService auditService;

    public record ImportResult(
        boolean dryRun,
        int totalRows,
        int validRows,
        int importedRows,
        List<String> errors
    ) {}

    @Transactional
    public ImportResult importCsv(UUID gymId, MultipartFile file, boolean dryRun) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new BusinessException("File CSV vuoto");
        }
        Gym gym = gymRepository.findById(gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("Gym", gymId));

        List<User> toSave = new ArrayList<>();
        List<String> errors = new ArrayList<>();
        int total = 0;

        try (BufferedReader reader = new BufferedReader(new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            int lineNum = 0;
            while ((line = reader.readLine()) != null) {
                lineNum++;
                String trimmed = line.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                if (lineNum == 1 && trimmed.toLowerCase().contains("firstname")) {
                    continue;
                }
                total++;
                String[] cols = trimmed.split("[,;]", -1);
                if (cols.length < 2 || cols[0].isBlank() || cols[1].isBlank()) {
                    errors.add("Riga " + lineNum + ": nome e cognome obbligatori");
                    continue;
                }
                String firstName = cols[0].trim();
                String lastName = cols[1].trim();
                String email = cols.length > 2 && !cols[2].isBlank() ? cols[2].trim() : null;
                String phone = cols.length > 3 && !cols[3].isBlank() ? cols[3].trim() : null;
                String fiscalCode = cols.length > 4 && !cols[4].isBlank() ? cols[4].trim().toUpperCase() : null;
                LocalDate birthDate = null;
                if (cols.length > 5 && !cols[5].isBlank()) {
                    try {
                        birthDate = LocalDate.parse(cols[5].trim());
                    } catch (Exception e) {
                        errors.add("Riga " + lineNum + ": data nascita non valida (atteso YYYY-MM-DD)");
                        continue;
                    }
                }
                String sex = cols.length > 6 && !cols[6].isBlank() ? cols[6].trim().toUpperCase() : null;

                if (email != null && userRepository.existsByEmailAndGymId(email, gymId)) {
                    errors.add("Riga " + lineNum + ": email già presente (" + email + ")");
                    continue;
                }

                toSave.add(User.builder()
                    .gym(gym)
                    .firstName(firstName)
                    .lastName(lastName)
                    .email(email)
                    .phone(phone)
                    .fiscalCode(fiscalCode)
                    .birthDate(birthDate)
                    .sex(sex)
                    .active(true)
                    .build());
            }
        }

        int imported = 0;
        if (!dryRun && !toSave.isEmpty()) {
            for (User u : toSave) {
                entitlementService.checkActiveMemberQuota(gymId);
                u.setClientCode(gymCounterService.nextClientCode(gymId));
                userRepository.save(u);
                imported++;
            }
            auditService.log("MEMBERS_CSV_IMPORTED", "User", String.valueOf(imported), null,
                Map.of("imported", imported, "errors", errors.size()));
        }

        return new ImportResult(dryRun, total, toSave.size(), imported, errors);
    }
}
