package com.gymflow.app.core.staff;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.dto.StaffUserRequest;
import com.gymflow.app.core.staff.dto.StaffUserResponse;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class StaffUserService {

    private static final String ADMIN_ROLE_NAME = "ADMIN";

    private final StaffUserRepository staffUserRepository;
    private final RoleRepository roleRepository;
    private final GymRepository gymRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.gymflow.app.platform.service.EntitlementService entitlementService;

    @Transactional(readOnly = true)
    public List<StaffUserResponse> listByGym(UUID gymId) {
        return staffUserRepository.findByGymIdOrderByFirstNameAscLastNameAsc(gymId).stream()
            .map(this::toResponse)
            .toList();
    }

    @Transactional
    public StaffUserResponse create(UUID gymId, StaffUserRequest request) {
        if (entitlementService != null) {
            entitlementService.checkStaffUserQuota(gymId);
        }
        if (request.password() == null || request.password().isBlank()) {
            throw new BusinessException("La password è obbligatoria per i nuovi account");
        }
        String normalizedEmail = request.email().trim().toLowerCase();
        if (staffUserRepository.existsByEmail(normalizedEmail)) {
            throw new BusinessException("Un operatore con questa email esiste già");
        }

        Gym gym = gymRepository.findById(gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("Palestra", gymId));

        Role role = resolveRoleForGym(request.roleId(), gymId);

        StaffUser staffUser = StaffUser.builder()
            .gym(gym)
            .email(normalizedEmail)
            .passwordHash(passwordEncoder.encode(request.password()))
            .firstName(request.firstName().trim())
            .lastName(request.lastName() != null ? request.lastName().trim() : "")
            .role(role)
            .active(request.active() != null ? request.active() : true)
            .build();

        StaffUser saved = staffUserRepository.save(staffUser);
        auditService.log("STAFF_USER_CREATED", "StaffUser", saved.getId().toString());
        return toResponse(saved);
    }

    @Transactional
    public StaffUserResponse update(UUID staffUserId, UUID gymId, UUID currentUserId, StaffUserRequest request) {
        StaffUser staffUser = staffUserRepository.findById(staffUserId)
            .orElseThrow(() -> new ResourceNotFoundException("Operatore non trovato"));

        if (!staffUser.getGym().getId().equals(gymId)) {
            throw new BusinessException("Operazione non autorizzata per questa palestra");
        }

        if (currentUserId != null && currentUserId.equals(staffUserId) && Boolean.FALSE.equals(request.active())) {
            throw new BusinessException("Non puoi disattivare il tuo stesso account");
        }

        String normalizedEmail = request.email().trim().toLowerCase();
        if (!staffUser.getEmail().equalsIgnoreCase(normalizedEmail) && staffUserRepository.existsByEmail(normalizedEmail)) {
            throw new BusinessException("Un operatore con questa email esiste già");
        }

        Role role = resolveRoleForGym(request.roleId(), gymId);

        boolean willRemainActive = request.active() != null ? request.active() : staffUser.isActive();
        boolean willRemainAdmin = ADMIN_ROLE_NAME.equalsIgnoreCase(role.getName());
        if (!willRemainActive || !willRemainAdmin) {
            ensureNotLastActiveAdmin(gymId, staffUser);
        }

        staffUser.setEmail(normalizedEmail);
        staffUser.setFirstName(request.firstName().trim());
        staffUser.setLastName(request.lastName() != null ? request.lastName().trim() : "");
        staffUser.setRole(role);

        if (request.active() != null) {
            staffUser.setActive(request.active());
        }

        if (request.password() != null && !request.password().isBlank()) {
            staffUser.setPasswordHash(passwordEncoder.encode(request.password()));
        }

        StaffUser saved = staffUserRepository.save(staffUser);
        auditService.log("STAFF_USER_UPDATED", "StaffUser", saved.getId().toString());
        return toResponse(saved);
    }

    @Transactional
    public void delete(UUID staffUserId, UUID gymId, UUID currentUserId) {
        if (currentUserId != null && currentUserId.equals(staffUserId)) {
            throw new BusinessException("Non puoi eliminare il tuo stesso account");
        }

        StaffUser staffUser = staffUserRepository.findById(staffUserId)
            .orElseThrow(() -> new ResourceNotFoundException("Operatore non trovato"));

        if (!staffUser.getGym().getId().equals(gymId)) {
            throw new BusinessException("Operazione non autorizzata per questa palestra");
        }

        ensureNotLastActiveAdmin(gymId, staffUser);

        staffUserRepository.delete(staffUser);
        auditService.log("STAFF_USER_DELETED", "StaffUser", staffUserId.toString());
    }

    private Role resolveRoleForGym(Long roleId, UUID gymId) {
        return roleRepository.findByIdAndGymIsNullOrGymId(roleId, gymId)
            .orElseThrow(() -> new BusinessException("Ruolo non valido o non appartenente a questa palestra"));
    }

    private void ensureNotLastActiveAdmin(UUID gymId, StaffUser target) {
        if (target.getRole() != null
            && ADMIN_ROLE_NAME.equalsIgnoreCase(target.getRole().getName())
            && target.isActive()) {
            long activeAdmins = staffUserRepository.countByGymIdAndRoleNameAndActiveTrue(gymId, ADMIN_ROLE_NAME);
            if (activeAdmins <= 1) {
                throw new BusinessException("Impossibile rimuovere o disattivare l'ultimo amministratore attivo della palestra");
            }
        }
    }

    private StaffUserResponse toResponse(StaffUser u) {
        return new StaffUserResponse(
            u.getId(),
            u.getGym().getId(),
            u.getEmail(),
            u.getFirstName(),
            u.getLastName(),
            u.getFullName(),
            u.getRole().getId(),
            u.getRole().getName(),
            u.getPermissionNames().stream().collect(Collectors.toSet()),
            u.isActive(),
            u.getLastLoginAt(),
            u.getCreatedAt()
        );
    }
}
