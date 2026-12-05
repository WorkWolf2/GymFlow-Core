package com.gymflow.app.shared.tenant;

import com.gymflow.app.PostgresTestContainer;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.RoleRepository;
import com.gymflow.app.courses.entity.Course;
import com.gymflow.app.courses.entity.CourseType;
import com.gymflow.app.courses.repository.CourseRepository;
import com.gymflow.app.courses.repository.CourseTypeRepository;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.UserRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Import(PostgresTestContainer.class)
@ActiveProfiles("test")
@Transactional
class RlsIsolationIT {

    @Autowired private GymRepository gymRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private CourseTypeRepository courseTypeRepository;
    @Autowired private CourseRepository courseRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private EntityManager entityManager;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private PlatformTransactionManager transactionManager;

    private Gym gymA;
    private Gym gymB;
    private User userA;
    private User userB;
    private Course courseA;
    private Course courseB;
    private Role roleA;
    private Role roleB;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        gymA = gymRepository.save(Gym.builder()
            .name("RLS Gym A").slug("rls-a-" + suffix).active(true).status("ACTIVE").settings(Map.of()).build());
        gymB = gymRepository.save(Gym.builder()
            .name("RLS Gym B").slug("rls-b-" + suffix).active(true).status("ACTIVE").settings(Map.of()).build());

        userA = userRepository.save(User.builder()
            .gym(gymA).clientCode(9001L).firstName("Alice").lastName("Alpha")
            .email("alice-" + suffix + "@test.it").active(true).build());
        userB = userRepository.save(User.builder()
            .gym(gymB).clientCode(9002L).firstName("Bob").lastName("Beta")
            .email("bob-" + suffix + "@test.it").active(true).build());

        CourseType typeA = courseTypeRepository.save(CourseType.builder()
            .gym(gymA).name("Pilates A " + suffix).active(true).build());
        CourseType typeB = courseTypeRepository.save(CourseType.builder()
            .gym(gymB).name("Pilates B " + suffix).active(true).build());

        courseA = courseRepository.save(Course.builder()
            .gym(gymA).courseType(typeA).name("Course A " + suffix).active(true).build());
        courseB = courseRepository.save(Course.builder()
            .gym(gymB).courseType(typeB).name("Course B " + suffix).active(true).build());

        roleA = roleRepository.save(Role.builder()
            .gym(gymA).name("CUSTOM_A_" + suffix).description("Role A").build());
        roleB = roleRepository.save(Role.builder()
            .gym(gymB).name("CUSTOM_B_" + suffix).description("Role B").build());

        entityManager.flush();
        entityManager.clear();
    }

    @Test
    void tenantA_seesOnlyOwnUsersAndCourses_underGymflowAppRole() {
        switchToRlsTenant(gymA.getId(), false);

        List<UUID> visibleUsers = jdbcTemplate.queryForList(
            "SELECT id FROM users WHERE id IN (?, ?)", UUID.class, userA.getId(), userB.getId());
        assertEquals(List.of(userA.getId()), visibleUsers);

        List<UUID> visibleCourses = jdbcTemplate.queryForList(
            "SELECT id FROM courses WHERE id IN (?, ?)", UUID.class, courseA.getId(), courseB.getId());
        assertEquals(List.of(courseA.getId()), visibleCourses);
    }

    @Test
    void tenantA_insertForTenantB_failsWithRlsViolation() {
        switchToRlsTenant(gymA.getId(), false);

        UUID forbiddenId = UUID.randomUUID();
        Exception ex = assertThrows(Exception.class, () ->
            jdbcTemplate.update(
                "INSERT INTO users (id, gym_id, first_name, last_name, active, created_at, updated_at) " +
                "VALUES (?, ?, 'Eve', 'Intruder', true, now(), now())",
                forbiddenId, gymB.getId()
            )
        );
        String causeMsg = ex.getCause() != null && ex.getCause().getMessage() != null
            ? ex.getCause().getMessage().toLowerCase()
            : "";
        String sqlState = ex.getCause() instanceof java.sql.SQLException sqlEx ? sqlEx.getSQLState() : "";
        assertTrue(causeMsg.contains("row-level security") || "42501".equals(sqlState),
            "Expected PostgreSQL RLS violation, got: " + ex.getMessage() + " / cause: " + causeMsg);
    }

    @Test
    void platformScope_seesBothTenants() {
        switchToRlsTenant(null, true);

        List<UUID> visibleUsers = jdbcTemplate.queryForList(
            "SELECT id FROM users WHERE id IN (?, ?)", UUID.class, userA.getId(), userB.getId());
        assertEquals(2, visibleUsers.size());
        assertTrue(visibleUsers.containsAll(List.of(userA.getId(), userB.getId())));

        List<UUID> visibleCourses = jdbcTemplate.queryForList(
            "SELECT id FROM courses WHERE id IN (?, ?)", UUID.class, courseA.getId(), courseB.getId());
        assertEquals(2, visibleCourses.size());
        assertTrue(visibleCourses.containsAll(List.of(courseA.getId(), courseB.getId())));
    }

    @Test
    void rolesTable_returnsSystemRolesAndOwnGymRoles_neverOtherGymRoles() {
        switchToRlsTenant(gymA.getId(), false);

        List<String> roleNames = jdbcTemplate.queryForList("SELECT name FROM roles", String.class);
        assertTrue(roleNames.contains("ADMIN"), "System role ADMIN should be visible");
        assertTrue(roleNames.contains(roleA.getName()), "Own gym role should be visible");
        assertFalse(roleNames.contains(roleB.getName()), "Other gym role must NOT be visible");
    }

    @Test
    void transactionManager_bindsRlsSessionGucsFromTenantContext() {
        TenantContext.runInTenant(gymA.getId(), () -> {
            TransactionTemplate template = new TransactionTemplate(transactionManager);
            template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            template.executeWithoutResult(status -> {
                String currentGym = jdbcTemplate.queryForObject(
                    "SELECT current_setting('app.current_gym_id', true)", String.class);
                String platformScope = jdbcTemplate.queryForObject(
                    "SELECT current_setting('app.platform_scope', true)", String.class);
                assertEquals(gymA.getId().toString(), currentGym);
                assertEquals("false", platformScope);
            });
        });
    }

    private void switchToRlsTenant(UUID gymId, boolean platformScope) {
        jdbcTemplate.execute("SET LOCAL ROLE gymflow_app");
        jdbcTemplate.queryForMap(
            "SELECT set_config('app.current_gym_id', ?, true), set_config('app.platform_scope', ?, true)",
            gymId != null ? gymId.toString() : "",
            String.valueOf(platformScope)
        );
    }
}
