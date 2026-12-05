package com.gymflow.app.courses;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.gym.GymSettingsService;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.courses.entity.Course;
import com.gymflow.app.courses.entity.CourseType;
import com.gymflow.app.courses.repository.CourseRepository;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.payments.entity.Payment;
import com.gymflow.app.payments.entity.PaymentMethod;
import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.payments.repository.ReceiptRepository;
import com.gymflow.app.payments.service.ReceiptService;
import com.gymflow.app.platform.service.EntitlementService;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.subscriptions.dto.SubscriptionRequest;
import com.gymflow.app.subscriptions.dto.SubscriptionResponse;
import com.gymflow.app.subscriptions.dto.SubscriptionUpdateRequest;
import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.subscriptions.entity.SubscriptionType;
import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import com.gymflow.app.subscriptions.repository.SubscriptionTypeRepository;
import com.gymflow.app.subscriptions.service.SubscriptionService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SubscriptionCourseAssociationTest {

    @Mock private SubscriptionRepository subscriptionRepository;
    @Mock private SubscriptionTypeRepository subscriptionTypeRepository;
    @Mock private UserRepository userRepository;
    @Mock private PaymentRepository paymentRepository;
    @Mock private GymRepository gymRepository;
    @Mock private GymSettingsService gymSettingsService;
    @Mock private StaffUserRepository staffUserRepository;
    @Mock private ReceiptRepository receiptRepository;
    @Mock private ReceiptService receiptService;
    @Mock private AuditService auditService;
    @Mock private CourseRepository courseRepository;
    @Mock private EntitlementService entitlementService;

    @InjectMocks
    private SubscriptionService subscriptionService;

    private UUID gymId;
    private Gym gym;
    private User user;
    private SubscriptionType abbonamentoType;
    private SubscriptionType assicurazioneType;
    private Course activeCourse;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        gym = Gym.builder().id(gymId).name("Gym A").build();
        user = User.builder().id(UUID.randomUUID()).gym(gym).build();
        abbonamentoType = SubscriptionType.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .name("Mensile")
            .type(SubscriptionTypeEnum.ABBONAMENTO)
            .validityDays(30)
            .basePrice(new BigDecimal("60.00"))
            .build();
        assicurazioneType = SubscriptionType.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .name("Assicurazione Annuale")
            .type(SubscriptionTypeEnum.ASSICURAZIONE)
            .validityDays(365)
            .basePrice(new BigDecimal("25.00"))
            .build();
        CourseType courseType = CourseType.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .name("Functional")
            .color("#10b981")
            .active(true)
            .build();
        activeCourse = Course.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .courseType(courseType)
            .name("Cross Training")
            .color("#10b981")
            .active(true)
            .build();

        Role role = Role.builder().name("ADMIN").permissions(Set.of()).build();
        StaffUser staffUser = StaffUser.builder()
            .id(staffId)
            .gym(gym)
            .email("admin@gyma.it")
            .passwordHash("hash")
            .role(role)
            .active(true)
            .build();
        StaffUserDetails principal = new StaffUserDetails(staffUser);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void create_associatesValidActiveCourse() {
        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(user.getId(), gymId)).thenReturn(Optional.of(user));
        when(subscriptionTypeRepository.findByIdAndGymId(abbonamentoType.getId(), gymId))
            .thenReturn(Optional.of(abbonamentoType));
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(activeCourse.getId(), gymId))
            .thenReturn(Optional.of(activeCourse));
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> {
            Subscription s = inv.getArgument(0);
            s.setId(UUID.randomUUID());
            return s;
        });
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionRequest req = new SubscriptionRequest(
            user.getId(), abbonamentoType.getId(), LocalDate.now(), null,
            new BigDecimal("60.00"), BigDecimal.ZERO, PaymentMethod.CASH, null, null, activeCourse.getId()
        );

        Subscription saved = subscriptionService.create(req);
        SubscriptionResponse resp = SubscriptionResponse.from(saved);

        assertEquals(activeCourse.getId(), saved.getCourse().getId());
        assertEquals(activeCourse.getId(), resp.courseId());
        assertEquals("Cross Training", resp.courseName());
        assertEquals("Functional", resp.courseTypeName());
        assertEquals("#10b981", resp.courseColor());
    }

    @Test
    void create_rejectsInactiveCourse() {
        activeCourse.setActive(false);
        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(user.getId(), gymId)).thenReturn(Optional.of(user));
        when(subscriptionTypeRepository.findByIdAndGymId(abbonamentoType.getId(), gymId))
            .thenReturn(Optional.of(abbonamentoType));
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(activeCourse.getId(), gymId))
            .thenReturn(Optional.of(activeCourse));

        SubscriptionRequest req = new SubscriptionRequest(
            user.getId(), abbonamentoType.getId(), LocalDate.now(), null,
            new BigDecimal("60.00"), BigDecimal.ZERO, PaymentMethod.CASH, null, null, activeCourse.getId()
        );

        assertThrows(BusinessException.class, () -> subscriptionService.create(req));
        verify(subscriptionRepository, never()).save(any());
    }

    @Test
    void create_rejectsCrossTenantCourse() {
        UUID otherCourseId = UUID.randomUUID();
        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(user.getId(), gymId)).thenReturn(Optional.of(user));
        when(subscriptionTypeRepository.findByIdAndGymId(abbonamentoType.getId(), gymId))
            .thenReturn(Optional.of(abbonamentoType));
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(otherCourseId, gymId))
            .thenReturn(Optional.empty());

        SubscriptionRequest req = new SubscriptionRequest(
            user.getId(), abbonamentoType.getId(), LocalDate.now(), null,
            new BigDecimal("60.00"), BigDecimal.ZERO, PaymentMethod.CASH, null, null, otherCourseId
        );

        assertThrows(ResourceNotFoundException.class, () -> subscriptionService.create(req));
        verify(subscriptionRepository, never()).save(any());
    }

    @Test
    void create_requiresCourseWhenCoursesFeatureEnabledAndNotInsurance() {
        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(user.getId(), gymId)).thenReturn(Optional.of(user));
        when(subscriptionTypeRepository.findByIdAndGymId(abbonamentoType.getId(), gymId))
            .thenReturn(Optional.of(abbonamentoType));
        when(entitlementService.isFeatureEnabled(gymId, "COURSES")).thenReturn(true);

        SubscriptionRequest req = new SubscriptionRequest(
            user.getId(), abbonamentoType.getId(), LocalDate.now(), null,
            new BigDecimal("60.00"), BigDecimal.ZERO, PaymentMethod.CASH, null, null, null
        );

        assertThrows(BusinessException.class, () -> subscriptionService.create(req));
        verify(subscriptionRepository, never()).save(any());
    }

    @Test
    void create_allowsNullCourseForInsuranceEvenWhenCoursesFeatureEnabled() {
        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(user.getId(), gymId)).thenReturn(Optional.of(user));
        when(subscriptionTypeRepository.findByIdAndGymId(assicurazioneType.getId(), gymId))
            .thenReturn(Optional.of(assicurazioneType));
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> {
            Subscription s = inv.getArgument(0);
            s.setId(UUID.randomUUID());
            return s;
        });
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionRequest req = new SubscriptionRequest(
            user.getId(), assicurazioneType.getId(), LocalDate.now(), null,
            new BigDecimal("25.00"), BigDecimal.ZERO, PaymentMethod.CASH, null, null, null
        );

        Subscription saved = subscriptionService.create(req);
        SubscriptionResponse resp = SubscriptionResponse.from(saved);

        assertNull(saved.getCourse());
        assertNull(resp.courseId());
        assertNull(resp.courseName());
    }

    @Test
    void update_associatesValidCourseAndRejectsCrossTenantCourse() {
        UUID subId = UUID.randomUUID();
        Subscription existing = Subscription.builder()
            .id(subId)
            .user(user)
            .subscriptionType(abbonamentoType)
            .startDate(LocalDate.now())
            .endDate(LocalDate.now().plusDays(30))
            .build();
        when(subscriptionRepository.findById(subId)).thenReturn(Optional.of(existing));

        UUID otherCourseId = UUID.randomUUID();
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(otherCourseId, gymId)).thenReturn(Optional.empty());
        SubscriptionUpdateRequest crossTenant = new SubscriptionUpdateRequest(
            null, LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("60.00"), null, null, null, null, otherCourseId
        );
        assertThrows(ResourceNotFoundException.class, () -> subscriptionService.update(subId, crossTenant));

        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(activeCourse.getId(), gymId))
            .thenReturn(Optional.of(activeCourse));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionUpdateRequest valid = new SubscriptionUpdateRequest(
            null, LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("60.00"), null, null, null, null, activeCourse.getId()
        );
        Subscription updated = subscriptionService.update(subId, valid);
        assertEquals(activeCourse.getId(), updated.getCourse().getId());
    }

    @Test
    void update_rejectsInactiveNewCourse() {
        UUID subId = UUID.randomUUID();
        Subscription existing = Subscription.builder()
            .id(subId)
            .user(user)
            .subscriptionType(abbonamentoType)
            .startDate(LocalDate.now())
            .endDate(LocalDate.now().plusDays(30))
            .build();
        when(subscriptionRepository.findById(subId)).thenReturn(Optional.of(existing));

        activeCourse.setActive(false);
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(activeCourse.getId(), gymId))
            .thenReturn(Optional.of(activeCourse));

        SubscriptionUpdateRequest req = new SubscriptionUpdateRequest(
            null, LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("60.00"), null, null, null, null, activeCourse.getId()
        );

        assertThrows(BusinessException.class, () -> subscriptionService.update(subId, req));
        verify(subscriptionRepository, never()).save(any());
    }

    @Test
    void update_rejectsSwitchingInsuranceToAbbonamentoWithoutCourseWhenCoursesEnabled() {
        UUID subId = UUID.randomUUID();
        Subscription existing = Subscription.builder()
            .id(subId)
            .user(user)
            .subscriptionType(assicurazioneType)
            .startDate(LocalDate.now())
            .endDate(LocalDate.now().plusDays(365))
            .build();
        when(subscriptionRepository.findById(subId)).thenReturn(Optional.of(existing));
        when(subscriptionTypeRepository.findByIdAndGymId(abbonamentoType.getId(), gymId))
            .thenReturn(Optional.of(abbonamentoType));
        when(entitlementService.isFeatureEnabled(gymId, "COURSES")).thenReturn(true);

        SubscriptionUpdateRequest req = new SubscriptionUpdateRequest(
            abbonamentoType.getId(), LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("60.00"), null, null, null, null, null
        );

        assertThrows(BusinessException.class, () -> subscriptionService.update(subId, req));
        verify(subscriptionRepository, never()).save(any());
    }

    @Test
    void update_clearsCourseWhenSwitchingToInsurance() {
        UUID subId = UUID.randomUUID();
        Subscription existing = Subscription.builder()
            .id(subId)
            .user(user)
            .subscriptionType(abbonamentoType)
            .course(activeCourse)
            .startDate(LocalDate.now())
            .endDate(LocalDate.now().plusDays(30))
            .build();
        when(subscriptionRepository.findById(subId)).thenReturn(Optional.of(existing));
        when(subscriptionTypeRepository.findByIdAndGymId(assicurazioneType.getId(), gymId))
            .thenReturn(Optional.of(assicurazioneType));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionUpdateRequest req = new SubscriptionUpdateRequest(
            assicurazioneType.getId(), LocalDate.now(), LocalDate.now().plusDays(365),
            new BigDecimal("25.00"), null, null, null, null, activeCourse.getId()
        );

        Subscription updated = subscriptionService.update(subId, req);
        assertNull(updated.getCourse());
    }
}
