package com.gymflow.app.subscriptions.service;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.courses.entity.Course;
import com.gymflow.app.courses.repository.CourseRepository;
import com.gymflow.app.platform.service.EntitlementService;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.gym.GymSettingsService;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.payments.entity.Payment;
import com.gymflow.app.payments.entity.PaymentMethod;
import com.gymflow.app.payments.entity.PaymentType;
import com.gymflow.app.payments.entity.Receipt;
import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.payments.repository.ReceiptRepository;
import com.gymflow.app.payments.service.ReceiptService;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.subscriptions.dto.StopAndGoRequest;
import com.gymflow.app.subscriptions.dto.SubscriptionRequest;
import com.gymflow.app.subscriptions.dto.SubscriptionUpdateRequest;
import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.subscriptions.entity.SubscriptionType;
import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import com.gymflow.app.subscriptions.repository.SubscriptionTypeRepository;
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
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SubscriptionServiceTest {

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
    private UUID staffId;
    private Gym gym;
    private User user;
    private SubscriptionType subType;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        staffId = UUID.randomUUID();
        gym = Gym.builder().id(gymId).name("Gym A").build();
        user = User.builder().id(UUID.randomUUID()).gym(gym).build();
        subType = SubscriptionType.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .name("Annuale")
            .type(SubscriptionTypeEnum.ABBONAMENTO)
            .validityDays(365)
            .basePrice(new BigDecimal("400.00"))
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
    void listByUser_scopesQueryByCurrentGymId() {
        when(subscriptionRepository.findByUserIdAndUserGymIdAndDeletedAtIsNullOrderByStartDateDesc(user.getId(), gymId))
            .thenReturn(List.of());

        subscriptionService.listByUser(user.getId());

        verify(subscriptionRepository).findByUserIdAndUserGymIdAndDeletedAtIsNullOrderByStartDateDesc(user.getId(), gymId);
        verify(subscriptionRepository, never()).findByUserIdAndDeletedAtIsNullOrderByStartDateDesc(any());
    }

    @Test
    void create_rejectsCrossTenantSubscriptionType() {
        UUID otherTypeId = UUID.randomUUID();
        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(user.getId(), gymId)).thenReturn(Optional.of(user));
        when(subscriptionTypeRepository.findByIdAndGymId(otherTypeId, gymId)).thenReturn(Optional.empty());

        SubscriptionRequest req = new SubscriptionRequest(
            user.getId(), otherTypeId, LocalDate.now(), null,
            new BigDecimal("100.00"), BigDecimal.ZERO, PaymentMethod.CASH, null, null, null
        );

        assertThrows(ResourceNotFoundException.class, () -> subscriptionService.create(req));
        verify(subscriptionRepository, never()).save(any());
    }

    @Test
    void create_rejectsNegativeDiscount() {
        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(user.getId(), gymId)).thenReturn(Optional.of(user));
        when(subscriptionTypeRepository.findByIdAndGymId(subType.getId(), gymId)).thenReturn(Optional.of(subType));
        when(entitlementService.isFeatureEnabled(gymId, "COURSES")).thenReturn(true);

        SubscriptionRequest req = new SubscriptionRequest(
            user.getId(), subType.getId(), LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("100.00"), new BigDecimal("-10.00"), PaymentMethod.CASH, null, null, null
        );

        assertThrows(BusinessException.class, () -> subscriptionService.create(req));
        verify(subscriptionRepository, never()).save(any());
    }

    @Test
    void update_rejectsCrossTenantTypeInvalidDatesAndNegativeValues() {
        UUID subId = UUID.randomUUID();
        Subscription existing = Subscription.builder()
            .id(subId)
            .user(user)
            .subscriptionType(subType)
            .startDate(LocalDate.now())
            .endDate(LocalDate.now().plusDays(365))
            .build();
        when(subscriptionRepository.findById(subId)).thenReturn(Optional.of(existing));

        UUID otherTypeId = UUID.randomUUID();
        when(subscriptionTypeRepository.findByIdAndGymId(otherTypeId, gymId)).thenReturn(Optional.empty());
        SubscriptionUpdateRequest crossType = new SubscriptionUpdateRequest(
            otherTypeId, LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("100.00"), null, null, null, null, null
        );
        assertThrows(ResourceNotFoundException.class, () -> subscriptionService.update(subId, crossType));

        SubscriptionUpdateRequest badDates = new SubscriptionUpdateRequest(
            null, LocalDate.now(), LocalDate.now().minusDays(1),
            new BigDecimal("100.00"), null, null, null, null, null
        );
        assertThrows(BusinessException.class, () -> subscriptionService.update(subId, badDates));

        SubscriptionUpdateRequest negPrice = new SubscriptionUpdateRequest(
            null, LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("-1.00"), null, null, null, null, null
        );
        assertThrows(BusinessException.class, () -> subscriptionService.update(subId, negPrice));

        SubscriptionUpdateRequest negEntries = new SubscriptionUpdateRequest(
            null, LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("10.00"), null, null, -1, null, null
        );
        assertThrows(BusinessException.class, () -> subscriptionService.update(subId, negEntries));
    }

    @Test
    void applyStopAndGo_rejectsSecondApplication() {
        UUID subId = UUID.randomUUID();
        Subscription annual = Subscription.builder()
            .id(subId)
            .user(user)
            .subscriptionType(subType)
            .startDate(LocalDate.now().minusDays(10))
            .endDate(LocalDate.now().plusDays(355))
            .stopAndGoApplied(true)
            .build();
        when(subscriptionRepository.findById(subId)).thenReturn(Optional.of(annual));

        assertThrows(BusinessException.class, () ->
            subscriptionService.applyStopAndGo(subId, new StopAndGoRequest(LocalDate.now(), PaymentMethod.CASH))
        );
        verify(subscriptionRepository, never()).save(any());
    }

    @Test
    void create_autoAssignsDefaultCourseFromSubscriptionTypeWhenRequestCourseIdIsNull() {
        Course defaultCourse = Course.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .name("Pilates")
            .color("#10b981")
            .active(true)
            .build();
        subType.setCourse(defaultCourse);

        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(user.getId(), gymId)).thenReturn(Optional.of(user));
        when(subscriptionTypeRepository.findByIdAndGymId(subType.getId(), gymId)).thenReturn(Optional.of(subType));
        when(entitlementService.isFeatureEnabled(gymId, "COURSES")).thenReturn(true);
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(staffUserRepository.findById(staffId)).thenReturn(Optional.empty());
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> {
            Subscription s = inv.getArgument(0);
            s.setId(UUID.randomUUID());
            return s;
        });
        when(paymentRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionRequest req = new SubscriptionRequest(
            user.getId(), subType.getId(), LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("100.00"), BigDecimal.ZERO, PaymentMethod.CASH, null, null, null
        );

        Subscription created = subscriptionService.create(req);

        assertEquals(defaultCourse, created.getCourse());
        verify(courseRepository, never()).findByIdAndGymIdAndDeletedAtIsNull(any(), any());
    }

    @Test
    void create_rejectsInactiveOrDeletedDefaultCourseWhenRequestCourseIdIsNull() {
        Course inactiveCourse = Course.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .name("Pilates")
            .active(false)
            .build();
        subType.setCourse(inactiveCourse);

        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(user.getId(), gymId)).thenReturn(Optional.of(user));
        when(subscriptionTypeRepository.findByIdAndGymId(subType.getId(), gymId)).thenReturn(Optional.of(subType));
        when(entitlementService.isFeatureEnabled(gymId, "COURSES")).thenReturn(true);

        SubscriptionRequest req = new SubscriptionRequest(
            user.getId(), subType.getId(), LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("100.00"), BigDecimal.ZERO, PaymentMethod.CASH, null, null, null
        );

        assertThrows(BusinessException.class, () -> subscriptionService.create(req));
        verify(subscriptionRepository, never()).save(any());

        inactiveCourse.setActive(true);
        inactiveCourse.setDeletedAt(LocalDateTime.now());
        assertThrows(BusinessException.class, () -> subscriptionService.create(req));
        verify(subscriptionRepository, never()).save(any());
    }

    @Test
    void create_allowsExplicitCourseIdOverrideOverTypeDefaultCourse() {
        Course defaultCourse = Course.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .name("Pilates")
            .active(true)
            .build();
        Course overrideCourse = Course.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .name("Yoga")
            .active(true)
            .build();
        subType.setCourse(defaultCourse);

        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(user.getId(), gymId)).thenReturn(Optional.of(user));
        when(subscriptionTypeRepository.findByIdAndGymId(subType.getId(), gymId)).thenReturn(Optional.of(subType));
        when(entitlementService.isFeatureEnabled(gymId, "COURSES")).thenReturn(true);
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(overrideCourse.getId(), gymId))
            .thenReturn(Optional.of(overrideCourse));
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(staffUserRepository.findById(staffId)).thenReturn(Optional.empty());
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> {
            Subscription s = inv.getArgument(0);
            s.setId(UUID.randomUUID());
            return s;
        });
        when(paymentRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionRequest req = new SubscriptionRequest(
            user.getId(), subType.getId(), LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("100.00"), BigDecimal.ZERO, PaymentMethod.CASH, null, null, overrideCourse.getId()
        );

        Subscription created = subscriptionService.create(req);

        assertEquals(overrideCourse, created.getCourse());
        verify(courseRepository).findByIdAndGymIdAndDeletedAtIsNull(overrideCourse.getId(), gymId);
    }

    @Test
    void create_unpaidSubscriptionSkipsPaymentAndReceipt() {
        when(userRepository.findByIdAndGymIdAndDeletedAtIsNull(user.getId(), gymId)).thenReturn(Optional.of(user));
        when(subscriptionTypeRepository.findByIdAndGymId(subType.getId(), gymId)).thenReturn(Optional.of(subType));
        when(entitlementService.isFeatureEnabled(gymId, "COURSES")).thenReturn(false);
        when(staffUserRepository.findById(staffId)).thenReturn(Optional.empty());
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> {
            Subscription s = inv.getArgument(0);
            s.setId(UUID.randomUUID());
            return s;
        });

        SubscriptionRequest req = new SubscriptionRequest(
            user.getId(), subType.getId(), LocalDate.now(), LocalDate.now().plusDays(30),
            new BigDecimal("100.00"), BigDecimal.ZERO, null, null, null, null, false
        );

        Subscription created = subscriptionService.create(req);

        assertFalse(created.isPaid());
        verify(paymentRepository, never()).save(any());
        verify(receiptService, never()).createReceiptForSubscription(any(), any());
    }

    @Test
    void updatePaidStatus_falseToTrueCreatesPaymentAndReceipt() {
        UUID subId = UUID.randomUUID();
        Subscription unpaid = Subscription.builder()
            .id(subId)
            .user(user)
            .subscriptionType(subType)
            .startDate(LocalDate.now())
            .endDate(LocalDate.now().plusDays(365))
            .price(new BigDecimal("400.00"))
            .paid(false)
            .build();

        when(subscriptionRepository.findById(subId)).thenReturn(Optional.of(unpaid));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> inv.getArgument(0));
        when(paymentRepository.findBySubscriptionIdAndDeletedAtIsNull(subId)).thenReturn(List.of());
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(staffUserRepository.findById(staffId)).thenReturn(Optional.empty());
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> {
            Payment p = inv.getArgument(0);
            p.setId(UUID.randomUUID());
            return p;
        });

        Subscription settled = subscriptionService.updatePaidStatus(subId, true, PaymentMethod.CARD);

        assertTrue(settled.isPaid());
        verify(paymentRepository).save(argThat(p ->
            p.getAmount().compareTo(new BigDecimal("400.00")) == 0
                && p.getMethod() == PaymentMethod.CARD
                && p.getType() == PaymentType.INCOME
                && p.getSubscription().equals(settled)
        ));
        verify(receiptService).createReceiptForSubscription(eq(settled), any(Payment.class));
        verify(auditService).log("SUBSCRIPTION_PAID_UPDATED", "Subscription", subId.toString());
    }

    @Test
    void updatePaidStatus_trueToFalseSoftDeletesPaymentsAndReceipts() {
        UUID subId = UUID.randomUUID();
        Subscription paidSub = Subscription.builder()
            .id(subId)
            .user(user)
            .subscriptionType(subType)
            .startDate(LocalDate.now())
            .endDate(LocalDate.now().plusDays(365))
            .price(new BigDecimal("400.00"))
            .paid(true)
            .build();
        Payment activePayment = Payment.builder().id(UUID.randomUUID()).subscription(paidSub).build();
        Receipt activeReceipt = Receipt.builder().id(UUID.randomUUID()).subscription(paidSub).build();

        when(subscriptionRepository.findById(subId)).thenReturn(Optional.of(paidSub));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> inv.getArgument(0));
        when(paymentRepository.findBySubscriptionIdAndDeletedAtIsNull(subId)).thenReturn(List.of(activePayment));
        when(receiptRepository.findBySubscriptionIdAndDeletedAtIsNull(subId)).thenReturn(List.of(activeReceipt));

        Subscription reversed = subscriptionService.updatePaidStatus(subId, false, null);

        assertFalse(reversed.isPaid());
        assertNotNull(activePayment.getDeletedAt());
        assertNotNull(activeReceipt.getDeletedAt());
        verify(paymentRepository).save(activePayment);
        verify(receiptRepository).save(activeReceipt);
        verify(auditService).log("SUBSCRIPTION_PAID_UPDATED", "Subscription", subId.toString());
    }

    @Test
    void updatePaidStatus_rejectsCrossTenantSubscription() {
        UUID subId = UUID.randomUUID();
        Gym otherGym = Gym.builder().id(UUID.randomUUID()).name("Other Gym").build();
        User otherUser = User.builder().id(UUID.randomUUID()).gym(otherGym).build();
        Subscription otherSub = Subscription.builder()
            .id(subId)
            .user(otherUser)
            .subscriptionType(subType)
            .startDate(LocalDate.now())
            .endDate(LocalDate.now().plusDays(365))
            .price(new BigDecimal("400.00"))
            .paid(false)
            .build();

        when(subscriptionRepository.findById(subId)).thenReturn(Optional.of(otherSub));

        assertThrows(ResourceNotFoundException.class, () ->
            subscriptionService.updatePaidStatus(subId, true, PaymentMethod.CASH)
        );
        verify(subscriptionRepository, never()).save(any());
        verify(paymentRepository, never()).save(any());
    }
}
