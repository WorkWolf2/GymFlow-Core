package com.gymflow.app.core.staff;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.dto.StaffUserRequest;
import com.gymflow.app.core.staff.dto.StaffUserResponse;
import com.gymflow.app.shared.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StaffUserServiceTest {

    @Mock
    private StaffUserRepository staffUserRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private GymRepository gymRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private AuditService auditService;

    @InjectMocks
    private StaffUserService staffUserService;

    private UUID gymId;
    private UUID adminId;
    private UUID otherAdminId;
    private Gym gym;
    private Role adminRole;
    private Role receptionRole;
    private StaffUser adminUser;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        otherAdminId = UUID.randomUUID();

        gym = new Gym();
        gym.setId(gymId);
        gym.setName("Test Gym");

        adminRole = Role.builder().id(1L).name("ADMIN").isSystem(true).permissions(Set.of()).build();
        receptionRole = Role.builder().id(2L).name("RECEPTION").isSystem(true).permissions(Set.of()).build();

        adminUser = StaffUser.builder()
            .id(adminId)
            .gym(gym)
            .email("admin@gym.it")
            .passwordHash("hash")
            .firstName("Mario")
            .lastName("Rossi")
            .role(adminRole)
            .active(true)
            .build();
    }

    @Test
    void listByGym_usesScopedRepositoryQuery() {
        when(staffUserRepository.findByGymIdOrderByFirstNameAscLastNameAsc(gymId)).thenReturn(List.of(adminUser));

        List<StaffUserResponse> result = staffUserService.listByGym(gymId);

        assertThat(result).hasSize(1);
        assertThat(result.get(0).email()).isEqualTo("admin@gym.it");
        verify(staffUserRepository, never()).findAll();
    }

    @Test
    void create_rejectsRoleFromAnotherGym() {
        StaffUserRequest req = new StaffUserRequest("new@gym.it", "Secret123!", "Luca", "Bianchi", 99L, true);
        when(staffUserRepository.existsByEmail("new@gym.it")).thenReturn(false);
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(roleRepository.findByIdAndGymIsNullOrGymId(99L, gymId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> staffUserService.create(gymId, req))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("Ruolo non valido");

        verify(staffUserRepository, never()).save(any());
    }

    @Test
    void update_rejectsSelfDeactivation() {
        StaffUserRequest req = new StaffUserRequest("admin@gym.it", null, "Mario", "Rossi", 1L, false);
        when(staffUserRepository.findById(adminId)).thenReturn(Optional.of(adminUser));

        assertThatThrownBy(() -> staffUserService.update(adminId, gymId, adminId, req))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("disattivare il tuo stesso account");

        verify(staffUserRepository, never()).save(any());
    }

    @Test
    void update_rejectsDemotingLastActiveAdmin() {
        StaffUserRequest req = new StaffUserRequest("admin@gym.it", null, "Mario", "Rossi", 2L, true);
        when(staffUserRepository.findById(adminId)).thenReturn(Optional.of(adminUser));
        when(roleRepository.findByIdAndGymIsNullOrGymId(2L, gymId)).thenReturn(Optional.of(receptionRole));
        when(staffUserRepository.countByGymIdAndRoleNameAndActiveTrue(gymId, "ADMIN")).thenReturn(1L);

        assertThatThrownBy(() -> staffUserService.update(adminId, gymId, otherAdminId, req))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("ultimo amministratore attivo");

        verify(staffUserRepository, never()).save(any());
    }

    @Test
    void update_allowsDemotingAdminWhenAnotherActiveAdminExists() {
        StaffUserRequest req = new StaffUserRequest("admin@gym.it", null, "Mario", "Rossi", 2L, true);
        when(staffUserRepository.findById(adminId)).thenReturn(Optional.of(adminUser));
        when(roleRepository.findByIdAndGymIsNullOrGymId(2L, gymId)).thenReturn(Optional.of(receptionRole));
        when(staffUserRepository.countByGymIdAndRoleNameAndActiveTrue(gymId, "ADMIN")).thenReturn(2L);
        when(staffUserRepository.save(any(StaffUser.class))).thenAnswer(inv -> inv.getArgument(0));

        StaffUserResponse response = staffUserService.update(adminId, gymId, otherAdminId, req);

        assertThat(response.roleName()).isEqualTo("RECEPTION");
    }

    @Test
    void delete_rejectsSelfDeletion() {
        assertThatThrownBy(() -> staffUserService.delete(adminId, gymId, adminId))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("eliminare il tuo stesso account");

        verify(staffUserRepository, never()).delete(any());
    }

    @Test
    void delete_rejectsDeletingLastActiveAdmin() {
        when(staffUserRepository.findById(adminId)).thenReturn(Optional.of(adminUser));
        when(staffUserRepository.countByGymIdAndRoleNameAndActiveTrue(gymId, "ADMIN")).thenReturn(1L);

        assertThatThrownBy(() -> staffUserService.delete(adminId, gymId, otherAdminId))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("ultimo amministratore attivo");

        verify(staffUserRepository, never()).delete(any());
    }
}
