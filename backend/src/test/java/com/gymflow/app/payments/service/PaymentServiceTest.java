package com.gymflow.app.payments.service;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.payments.dto.PaymentRequest;
import com.gymflow.app.payments.entity.Payment;
import com.gymflow.app.payments.entity.PaymentMethod;
import com.gymflow.app.payments.entity.PaymentType;
import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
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
class PaymentServiceTest {

    @Mock private PaymentRepository paymentRepository;
    @Mock private GymRepository gymRepository;
    @Mock private UserRepository userRepository;
    @Mock private SubscriptionRepository subscriptionRepository;
    @Mock private StaffUserRepository staffUserRepository;
    @Mock private AuditService auditService;

    @InjectMocks
    private PaymentService paymentService;

    private UUID gymId;
    private UUID otherGymId;
    private UUID staffId;
    private Gym gym;
    private Gym otherGym;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        otherGymId = UUID.randomUUID();
        staffId = UUID.randomUUID();

        gym = Gym.builder().id(gymId).name("Gym A").build();
        otherGym = Gym.builder().id(otherGymId).name("Gym B").build();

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
        UUID userId = UUID.randomUUID();
        when(paymentRepository.findByUserIdAndGymIdAndDeletedAtIsNullOrderByPaymentDateDesc(userId, gymId))
            .thenReturn(List.of());

        paymentService.listByUser(userId);

        verify(paymentRepository).findByUserIdAndGymIdAndDeletedAtIsNullOrderByPaymentDateDesc(userId, gymId);
        verify(paymentRepository, never()).findByUserIdAndDeletedAtIsNullOrderByPaymentDateDesc(any());
    }

    @Test
    void delete_rejectsCrossTenantOrMissingPayment() {
        UUID paymentId = UUID.randomUUID();
        when(paymentRepository.findByIdAndGymIdAndDeletedAtIsNull(paymentId, gymId))
            .thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> paymentService.delete(paymentId));
        verify(paymentRepository, never()).save(any());
    }

    @Test
    void create_rejectsCrossTenantSubscriptionId() {
        UUID otherSubId = UUID.randomUUID();
        User otherUser = User.builder().id(UUID.randomUUID()).gym(otherGym).build();
        Subscription otherSub = Subscription.builder().id(otherSubId).user(otherUser).build();

        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(staffUserRepository.findById(staffId)).thenReturn(Optional.empty());
        when(subscriptionRepository.findById(otherSubId)).thenReturn(Optional.of(otherSub));

        PaymentRequest req = new PaymentRequest(
            null, otherSubId, new BigDecimal("50.00"),
            null, null, PaymentMethod.CASH, PaymentType.INCOME, LocalDate.now(), "test"
        );

        assertThrows(ResourceNotFoundException.class, () -> paymentService.create(req));
        verify(paymentRepository, never()).save(any());
    }

    @Test
    void create_rejectsNegativeDiscountAndDiscountExceedingGross() {
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(staffUserRepository.findById(staffId)).thenReturn(Optional.empty());

        PaymentRequest negDiscount = new PaymentRequest(
            null, null, new BigDecimal("50.00"),
            new BigDecimal("50.00"), new BigDecimal("-5.00"),
            PaymentMethod.CASH, PaymentType.INCOME, LocalDate.now(), null
        );
        assertThrows(BusinessException.class, () -> paymentService.create(negDiscount));

        PaymentRequest overDiscount = new PaymentRequest(
            null, null, new BigDecimal("50.00"),
            new BigDecimal("50.00"), new BigDecimal("60.00"),
            PaymentMethod.CASH, PaymentType.INCOME, LocalDate.now(), null
        );
        assertThrows(BusinessException.class, () -> paymentService.create(overDiscount));
        verify(paymentRepository, never()).save(any());
    }

    @Test
    void create_fullDiscountProducesZeroNetWithoutFallbackToAmount() {
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(staffUserRepository.findById(staffId)).thenReturn(Optional.empty());
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> {
            Payment p = inv.getArgument(0);
            p.setId(UUID.randomUUID());
            return p;
        });

        PaymentRequest fullDiscount = new PaymentRequest(
            null, null, new BigDecimal("50.00"),
            new BigDecimal("50.00"), new BigDecimal("50.00"),
            PaymentMethod.VOUCHER, PaymentType.INCOME, LocalDate.now(), "100% sconto"
        );

        Payment saved = paymentService.create(fullDiscount);
        assertEquals(0, BigDecimal.ZERO.compareTo(saved.getAmount()));
        assertEquals(0, new BigDecimal("50.00").compareTo(saved.getGrossAmount()));
        assertEquals(0, new BigDecimal("50.00").compareTo(saved.getDiscountAmount()));
    }
}
