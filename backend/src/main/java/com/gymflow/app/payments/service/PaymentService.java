package com.gymflow.app.payments.service;


import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.payments.entity.Payment;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.payments.entity.PaymentMethod;
import com.gymflow.app.payments.entity.PaymentType;
import com.gymflow.app.payments.dto.PaymentRequest;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.members.repository.*;
import com.gymflow.app.subscriptions.repository.*;
import com.gymflow.app.payments.repository.*;
import com.gymflow.app.access.repository.*;
import com.gymflow.app.bookings.repository.*;
import com.gymflow.app.communications.repository.*;
import com.gymflow.app.core.gym.*;
import com.gymflow.app.core.staff.*;
import com.gymflow.app.core.audit.*;
import com.gymflow.app.core.auth.StaffUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final GymRepository gymRepository;
    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final StaffUserRepository staffUserRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<Payment> list(Pageable pageable) {
        return paymentRepository.findByGymIdAndDeletedAtIsNullOrderByPaymentDateDesc(currentGymId(), pageable);
    }

    @Transactional(readOnly = true)
    public List<Payment> listByUser(UUID userId) {
        return paymentRepository.findByUserIdAndGymIdAndDeletedAtIsNullOrderByPaymentDateDesc(userId, currentGymId());
    }

    @Transactional(readOnly = true)
    public List<Payment> listByDateRange(LocalDate from, LocalDate to) {
        return paymentRepository.findByGymAndDateRange(currentGymId(), from, to);
    }

    @Transactional
    public Payment create(PaymentRequest req) {
        UUID gymId = currentGymId();
        Gym gym = gymRepository.findById(gymId).orElseThrow();

        User user = null;
        if (req.userId() != null) {
            user = userRepository.findByIdAndGymIdAndDeletedAtIsNull(req.userId(), gymId)
                .orElseThrow(() -> ResourceNotFoundException.of("User", req.userId()));
        }

        StaffUser staffUser = staffUserRepository.findById(currentStaffId()).orElse(null);
        BigDecimal grossAmount = req.grossAmount() != null ? req.grossAmount() : req.amount();
        if (grossAmount == null || grossAmount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException("L'importo lordo deve essere maggiore di zero");
        }
        BigDecimal discountAmount = req.discountAmount() != null ? req.discountAmount() : BigDecimal.ZERO;
        if (discountAmount.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException("Lo sconto non può essere negativo");
        }
        if (discountAmount.compareTo(grossAmount) > 0) {
            throw new BusinessException("Lo sconto non può superare l'importo lordo");
        }
        BigDecimal netAmount = grossAmount.subtract(discountAmount);

        Subscription subscription = null;
        if (req.subscriptionId() != null) {
            subscription = subscriptionRepository.findById(req.subscriptionId())
                .filter(s -> s.getDeletedAt() == null && s.getUser() != null && s.getUser().getGym().getId().equals(gymId))
                .orElseThrow(() -> ResourceNotFoundException.of("Subscription", req.subscriptionId()));
        }

        Payment payment = Payment.builder()
            .gym(gym)
            .user(user)
            .subscription(subscription)
            .amount(netAmount)
            .grossAmount(grossAmount)
            .discountAmount(discountAmount)
            .method(req.method())
            .type(req.type() != null ? req.type() : PaymentType.INCOME)
            .paymentDate(req.paymentDate())
            .notes(req.notes())
            .createdBy(staffUser)
            .build();

        Payment saved = paymentRepository.save(payment);
        auditService.log("PAYMENT_CREATED", "Payment", saved.getId().toString());
        return saved;
    }

    @Transactional
    public void delete(UUID id) {
        Payment p = paymentRepository.findByIdAndGymIdAndDeletedAtIsNull(id, currentGymId())
            .orElseThrow(() -> ResourceNotFoundException.of("Payment", id));
        p.setDeletedAt(LocalDateTime.now());
        paymentRepository.save(p);
        auditService.log("PAYMENT_DELETED", "Payment", id.toString());
    }

    @Transactional(readOnly = true)
    public DailyStats getDailyStats(LocalDate date) {
        UUID gymId = currentGymId();
        BigDecimal cash = paymentRepository.sumByGymAndDate(gymId, date,
            PaymentMethod.CASH);
        BigDecimal card = paymentRepository.sumByGymAndDate(gymId, date,
            PaymentMethod.CARD);
        BigDecimal transfer = paymentRepository.sumByGymAndDate(gymId, date,
            PaymentMethod.TRANSFER);
        BigDecimal voucher = paymentRepository.sumByGymAndDate(gymId, date,
            PaymentMethod.VOUCHER);
        BigDecimal total = cash.add(card).add(transfer).add(voucher);
        return new DailyStats(date, total, cash, card, transfer, voucher);
    }

    @Transactional(readOnly = true)
    public List<LocalDate> getDatesWithPayments() {
        return paymentRepository.findDatesWithPayments(currentGymId());
    }

    public record DailyStats(LocalDate date, BigDecimal total, BigDecimal cash, BigDecimal card,
                             BigDecimal transfer, BigDecimal voucher) {}

    private UUID currentGymId() {
        return currentDetails().getGymId();
    }

    private UUID currentStaffId() {
        return currentDetails().getUserId();
    }

    private StaffUserDetails currentDetails() {
        return (StaffUserDetails) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}
