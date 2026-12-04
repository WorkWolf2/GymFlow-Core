package com.gymflow.app.core.staff;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.dto.PermissionResponse;
import com.gymflow.app.core.staff.dto.RoleRequest;
import com.gymflow.app.core.staff.dto.RoleResponse;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.shared.service.RealtimeEventService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class RoleService {

    private static final Set<String> RESERVED_ROLE_NAMES = Set.of(
        "ADMIN", "RECEPTION", "TRAINER", "SUPERADMIN", "SUPER_ADMIN", "PLATFORM_ADMIN", "SYSTEM", "ROOT"
    );

    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final StaffUserRepository staffUserRepository;
    private final GymRepository gymRepository;
    private final AuditService auditService;
    private final RealtimeEventService realtimeEventService;

    @Transactional(readOnly = true)
    public List<RoleResponse> listAvailableForGym(UUID gymId) {
        return roleRepository.findByGymIdIsNullOrGymIdOrderByIsSystemDescNameAsc(gymId).stream()
            .map(role -> RoleResponse.from(role, staffUserRepository.countByRoleIdAndGymId(role.getId(), gymId)))
            .toList();
    }

    @Transactional(readOnly = true)
    public List<PermissionResponse> listPermissionsCatalog() {
        return permissionRepository.findByScopeOrderByModuleAscIdAsc("TENANT").stream()
            .filter(p -> "TENANT".equalsIgnoreCase(p.getScope()))
            .map(PermissionResponse::from)
            .toList();
    }

    @Transactional
    public RoleResponse createCustomRole(UUID gymId, RoleRequest req) {
        String normalizedName = req.name().trim();
        validateRoleNameUniqueness(gymId, normalizedName, null);

        Set<Permission> resolvedPermissions = resolvePermissions(req.permissions());
        Gym gym = gymRepository.findById(gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("Palestra", gymId));

        Role role = Role.builder()
            .gym(gym)
            .name(normalizedName)
            .description(normalizeDescription(req.description()))
            .isSystem(false)
            .permissions(resolvedPermissions)
            .build();

        Role saved = roleRepository.save(role);
        auditService.log("ROLE_CREATED", "Role", saved.getId().toString());
        realtimeEventService.publish(gymId, "ROLE", "CREATED", saved.getId().toString(), Map.of("name", saved.getName()));
        log.info("Created custom role '{}' (id={}) for gym {}", saved.getName(), saved.getId(), gymId);

        return RoleResponse.from(saved, 0L);
    }

    @Transactional
    public RoleResponse updateCustomRole(Long id, UUID gymId, RoleRequest req) {
        Role role = roleRepository.findByIdAndGymIsNullOrGymId(id, gymId)
            .orElseThrow(() -> new ResourceNotFoundException("Ruolo non trovato"));

        if (role.isSystem() || role.getGym() == null) {
            throw new BusinessException("I ruoli di sistema non possono essere modificati");
        }

        String normalizedName = req.name().trim();
        validateRoleNameUniqueness(gymId, normalizedName, id);

        Set<Permission> resolvedPermissions = resolvePermissions(req.permissions());
        role.setName(normalizedName);
        role.setDescription(normalizeDescription(req.description()));
        role.getPermissions().clear();
        role.getPermissions().addAll(resolvedPermissions);

        Role saved = roleRepository.save(role);
        auditService.log("ROLE_UPDATED", "Role", saved.getId().toString());
        realtimeEventService.publish(gymId, "ROLE", "UPDATED", saved.getId().toString(), Map.of("name", saved.getName()));
        log.info("Updated custom role '{}' (id={}) for gym {}", saved.getName(), saved.getId(), gymId);

        long assignedCount = staffUserRepository.countByRoleIdAndGymId(saved.getId(), gymId);
        return RoleResponse.from(saved, assignedCount);
    }

    @Transactional
    public void deleteCustomRole(Long id, UUID gymId) {
        Role role = roleRepository.findByIdAndGymIsNullOrGymId(id, gymId)
            .orElseThrow(() -> new ResourceNotFoundException("Ruolo non trovato"));

        if (role.isSystem() || role.getGym() == null) {
            throw new BusinessException("I ruoli di sistema non possono essere eliminati");
        }

        long assignedCount = staffUserRepository.countByRoleIdAndGymId(id, gymId);
        if (assignedCount > 0) {
            throw new BusinessException(
                "Impossibile eliminare il ruolo: è ancora assegnato a " + assignedCount + " operatore/i"
            );
        }

        String roleName = role.getName();
        roleRepository.delete(role);
        auditService.log("ROLE_DELETED", "Role", id.toString());
        realtimeEventService.publish(gymId, "ROLE", "DELETED", id.toString(), Map.of("name", roleName));
        log.info("Deleted custom role '{}' (id={}) for gym {}", roleName, id, gymId);
    }

    private void validateRoleNameUniqueness(UUID gymId, String normalizedName, Long excludeRoleId) {
        if (RESERVED_ROLE_NAMES.contains(normalizedName.toUpperCase(Locale.ROOT))) {
            throw new BusinessException("Il nome ruolo '" + normalizedName + "' è riservato ai ruoli di sistema");
        }
        if (roleRepository.existsByGymIsNullAndNameIgnoreCase(normalizedName)) {
            throw new BusinessException("Esiste già un ruolo di sistema con questo nome");
        }
        boolean duplicateInGym = excludeRoleId == null
            ? roleRepository.existsByGymIdAndNameIgnoreCase(gymId, normalizedName)
            : roleRepository.existsByGymIdAndNameIgnoreCaseAndIdNot(gymId, normalizedName, excludeRoleId);
        if (duplicateInGym) {
            throw new BusinessException("Esiste già un ruolo personalizzato con questo nome");
        }
    }

    private Set<Permission> resolvePermissions(Set<String> permissionNames) {
        Set<String> normalized = permissionNames.stream()
            .filter(name -> name != null && !name.isBlank())
            .map(String::trim)
            .collect(Collectors.toSet());

        if (normalized.isEmpty()) {
            throw new BusinessException("Seleziona almeno un permesso valido");
        }

        List<Permission> resolved = permissionRepository.findByNameIn(normalized).stream()
            .filter(p -> p.getScope() == null || "TENANT".equalsIgnoreCase(p.getScope()))
            .toList();
        if (resolved.size() != normalized.size()) {
            Set<String> foundNames = resolved.stream().map(Permission::getName).collect(Collectors.toSet());
            List<String> unknown = normalized.stream().filter(n -> !foundNames.contains(n)).sorted().toList();
            throw new BusinessException("Permessi non validi: " + String.join(", ", unknown));
        }

        return new HashSet<>(resolved);
    }

    private String normalizeDescription(String description) {
        if (description == null) {
            return null;
        }
        String trimmed = description.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
