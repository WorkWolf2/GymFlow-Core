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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RoleServiceTest {

    @Mock
    private RoleRepository roleRepository;
    @Mock
    private PermissionRepository permissionRepository;
    @Mock
    private StaffUserRepository staffUserRepository;
    @Mock
    private GymRepository gymRepository;
    @Mock
    private AuditService auditService;
    @Mock
    private RealtimeEventService realtimeEventService;

    @InjectMocks
    private RoleService roleService;

    private UUID gymId;
    private Gym gym;
    private Permission userRead;
    private Permission subRead;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        gym = new Gym();
        gym.setId(gymId);
        gym.setName("Test Gym");

        userRead = Permission.builder()
            .id(1L)
            .name("USER_READ")
            .module("MEMBERS")
            .label("Visualizza soci")
            .description("Consente la visualizzazione dei soci")
            .build();

        subRead = Permission.builder()
            .id(2L)
            .name("SUBSCRIPTION_READ")
            .module("SUBSCRIPTIONS")
            .label("Visualizza abbonamenti")
            .description("Consente la visualizzazione degli abbonamenti")
            .build();
    }

    @Test
    void listAvailableForGym_returnsRolesWithAssignedCounts() {
        Role admin = Role.builder().id(1L).name("ADMIN").isSystem(true).permissions(Set.of(userRead, subRead)).build();
        Role coach = Role.builder().id(10L).gym(gym).name("Coach").isSystem(false).permissions(Set.of(userRead)).build();

        when(roleRepository.findByGymIdIsNullOrGymIdOrderByIsSystemDescNameAsc(gymId)).thenReturn(List.of(admin, coach));
        when(staffUserRepository.countByRoleIdAndGymId(1L, gymId)).thenReturn(2L);
        when(staffUserRepository.countByRoleIdAndGymId(10L, gymId)).thenReturn(3L);

        List<RoleResponse> result = roleService.listAvailableForGym(gymId);

        assertThat(result).hasSize(2);
        assertThat(result.get(0).name()).isEqualTo("ADMIN");
        assertThat(result.get(0).isSystem()).isTrue();
        assertThat(result.get(0).assignedUsersCount()).isEqualTo(2L);
        assertThat(result.get(0).permissions()).containsExactly("SUBSCRIPTION_READ", "USER_READ");
        assertThat(result.get(1).name()).isEqualTo("Coach");
        assertThat(result.get(1).isSystem()).isFalse();
        assertThat(result.get(1).assignedUsersCount()).isEqualTo(3L);
    }

    @Test
    void listPermissionsCatalog_returnsOrderedCatalog() {
        when(permissionRepository.findByScopeOrderByModuleAscIdAsc("TENANT")).thenReturn(List.of(userRead, subRead));

        List<PermissionResponse> catalog = roleService.listPermissionsCatalog();

        assertThat(catalog).hasSize(2);
        assertThat(catalog.get(0).name()).isEqualTo("USER_READ");
        assertThat(catalog.get(1).module()).isEqualTo("SUBSCRIPTIONS");
    }

    @Test
    void createCustomRole_succeedsAndPublishesAuditAndRealtime() {
        RoleRequest req = new RoleRequest(" Desk ", " Front desk ", Set.of("USER_READ", "SUBSCRIPTION_READ"));
        when(roleRepository.existsByGymIsNullAndNameIgnoreCase("Desk")).thenReturn(false);
        when(roleRepository.existsByGymIdAndNameIgnoreCase(gymId, "Desk")).thenReturn(false);
        when(permissionRepository.findByNameIn(Set.of("USER_READ", "SUBSCRIPTION_READ")))
            .thenReturn(List.of(userRead, subRead));
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(roleRepository.save(any(Role.class))).thenAnswer(inv -> {
            Role r = inv.getArgument(0);
            r.setId(42L);
            return r;
        });

        RoleResponse response = roleService.createCustomRole(gymId, req);

        assertThat(response.id()).isEqualTo(42L);
        assertThat(response.name()).isEqualTo("Desk");
        assertThat(response.description()).isEqualTo("Front desk");
        assertThat(response.isSystem()).isFalse();
        assertThat(response.assignedUsersCount()).isZero();
        assertThat(response.permissions()).containsExactly("SUBSCRIPTION_READ", "USER_READ");

        verify(auditService).log("ROLE_CREATED", "Role", "42");
        verify(realtimeEventService).publish(eq(gymId), eq("ROLE"), eq("CREATED"), eq("42"), any());
    }

    @Test
    void createCustomRole_rejectsReservedSystemNames() {
        RoleRequest req = new RoleRequest("admin", "Test", Set.of("USER_READ"));

        assertThatThrownBy(() -> roleService.createCustomRole(gymId, req))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("riservato");

        verify(roleRepository, never()).save(any());
    }

    @Test
    void createCustomRole_rejectsDuplicateNameInGym() {
        RoleRequest req = new RoleRequest("Coach", "Test", Set.of("USER_READ"));
        when(roleRepository.existsByGymIsNullAndNameIgnoreCase("Coach")).thenReturn(false);
        when(roleRepository.existsByGymIdAndNameIgnoreCase(gymId, "Coach")).thenReturn(true);

        assertThatThrownBy(() -> roleService.createCustomRole(gymId, req))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("Esiste già");

        verify(roleRepository, never()).save(any());
    }

    @Test
    void createCustomRole_rejectsUnknownPermissions() {
        RoleRequest req = new RoleRequest("Coach", "Test", Set.of("USER_READ", "FAKE_PERM"));
        when(roleRepository.existsByGymIsNullAndNameIgnoreCase("Coach")).thenReturn(false);
        when(roleRepository.existsByGymIdAndNameIgnoreCase(gymId, "Coach")).thenReturn(false);
        when(permissionRepository.findByNameIn(Set.of("USER_READ", "FAKE_PERM"))).thenReturn(List.of(userRead));

        assertThatThrownBy(() -> roleService.createCustomRole(gymId, req))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("FAKE_PERM");

        verify(roleRepository, never()).save(any());
    }

    @Test
    void updateCustomRole_succeedsForOwnGymCustomRole() {
        Role existing = Role.builder()
            .id(15L)
            .gym(gym)
            .name("OldName")
            .isSystem(false)
            .permissions(new HashSet<>(Set.of(userRead)))
            .build();
        RoleRequest req = new RoleRequest("NewName", "Updated desc", Set.of("SUBSCRIPTION_READ"));

        when(roleRepository.findByIdAndGymIsNullOrGymId(15L, gymId)).thenReturn(Optional.of(existing));
        when(roleRepository.existsByGymIsNullAndNameIgnoreCase("NewName")).thenReturn(false);
        when(roleRepository.existsByGymIdAndNameIgnoreCaseAndIdNot(gymId, "NewName", 15L)).thenReturn(false);
        when(permissionRepository.findByNameIn(Set.of("SUBSCRIPTION_READ"))).thenReturn(List.of(subRead));
        when(roleRepository.save(any(Role.class))).thenAnswer(inv -> inv.getArgument(0));
        when(staffUserRepository.countByRoleIdAndGymId(15L, gymId)).thenReturn(1L);

        RoleResponse response = roleService.updateCustomRole(15L, gymId, req);

        assertThat(response.name()).isEqualTo("NewName");
        assertThat(response.description()).isEqualTo("Updated desc");
        assertThat(response.permissions()).containsExactly("SUBSCRIPTION_READ");
        assertThat(response.assignedUsersCount()).isEqualTo(1L);
        verify(auditService).log("ROLE_UPDATED", "Role", "15");
    }

    @Test
    void updateCustomRole_rejectsSystemRoleOrCrossTenantIdor() {
        RoleRequest req = new RoleRequest("NewName", "Desc", Set.of("USER_READ"));
        when(roleRepository.findByIdAndGymIsNullOrGymId(1L, gymId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> roleService.updateCustomRole(1L, gymId, req))
            .isInstanceOf(ResourceNotFoundException.class);

        Role systemRole = Role.builder().id(2L).gym(null).name("RECEPTION").isSystem(true).build();
        when(roleRepository.findByIdAndGymIsNullOrGymId(2L, gymId)).thenReturn(Optional.of(systemRole));

        assertThatThrownBy(() -> roleService.updateCustomRole(2L, gymId, req))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("sistema");

        verify(roleRepository, never()).save(any());
    }

    @Test
    void deleteCustomRole_rejectsWhenRoleInUse() {
        Role existing = Role.builder().id(15L).gym(gym).name("Coach").isSystem(false).build();
        when(roleRepository.findByIdAndGymIsNullOrGymId(15L, gymId)).thenReturn(Optional.of(existing));
        when(staffUserRepository.countByRoleIdAndGymId(15L, gymId)).thenReturn(2L);

        assertThatThrownBy(() -> roleService.deleteCustomRole(15L, gymId))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("assegnato a 2 operatore/i");

        verify(roleRepository, never()).delete(any());
    }

    @Test
    void deleteCustomRole_succeedsWhenUnused() {
        Role existing = Role.builder().id(15L).gym(gym).name("Coach").isSystem(false).build();
        when(roleRepository.findByIdAndGymIsNullOrGymId(15L, gymId)).thenReturn(Optional.of(existing));
        when(staffUserRepository.countByRoleIdAndGymId(15L, gymId)).thenReturn(0L);

        roleService.deleteCustomRole(15L, gymId);

        verify(roleRepository).delete(existing);
        verify(auditService).log("ROLE_DELETED", "Role", "15");
        verify(realtimeEventService).publish(eq(gymId), eq("ROLE"), eq("DELETED"), eq("15"), any());
    }

    @Test
    void deleteCustomRole_rejectsCrossTenantOrSystemRole() {
        when(roleRepository.findByIdAndGymIsNullOrGymId(1L, gymId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> roleService.deleteCustomRole(1L, gymId))
            .isInstanceOf(ResourceNotFoundException.class);

        Role systemRole = Role.builder().id(2L).gym(null).name("RECEPTION").isSystem(true).build();
        when(roleRepository.findByIdAndGymIsNullOrGymId(2L, gymId)).thenReturn(Optional.of(systemRole));

        assertThatThrownBy(() -> roleService.deleteCustomRole(2L, gymId))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("sistema");

        verify(roleRepository, never()).delete(any());
    }
}
