package com.gymflow.app.subscriptions.service;

import com.gymflow.app.core.audit.AuditService;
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
import com.gymflow.app.payments.entity.PaymentMethod;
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
}
