package com.gymflow.app.subscriptions.service;


import com.gymflow.app.courses.entity.Course;
import com.gymflow.app.courses.repository.CourseRepository;
import com.gymflow.app.platform.service.EntitlementService;
import com.gymflow.app.payments.repository.ReceiptRepository;
import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.payments.entity.Receipt;
import com.gymflow.app.payments.entity.Payment;
import com.gymflow.app.subscriptions.repository.SubscriptionTypeRepository;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import com.gymflow.app.subscriptions.entity.SubscriptionType;
import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.payments.service.ReceiptService;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.gym.GymSettingsService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.members.entity.*;
import com.gymflow.app.subscriptions.entity.*;
import com.gymflow.app.payments.entity.*;
import com.gymflow.app.access.entity.*;
import com.gymflow.app.bookings.entity.*;
import com.gymflow.app.communications.entity.*;
import com.gymflow.app.core.gym.*;
import com.gymflow.app.core.staff.*;
import com.gymflow.app.shared.entity.*;
import com.gymflow.app.payments.entity.PaymentType;
import com.gymflow.app.subscriptions.dto.SubscriptionRequest;
import com.gymflow.app.subscriptions.dto.SubscriptionUpdateRequest;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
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
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class SubscriptionService {

    private final SubscriptionRepository subscriptionRepository;
    private final SubscriptionTypeRepository subscriptionTypeRepository;
    private final UserRepository userRepository;
    private final PaymentRepository paymentRepository;
    private final GymRepository gymRepository;
    private final GymSettingsService gymSettingsService;
    private final StaffUserRepository staffUserRepository;
    private final ReceiptRepository receiptRepository;
    private final ReceiptService receiptService;
    private final AuditService auditService;
    private final CourseRepository courseRepository;
    private final EntitlementService entitlementService;

    @Transactional
    public Subscription create(SubscriptionRequest request) {
        UUID gymId = currentGymId();
        UUID staffId = currentStaffId();

        User user = userRepository.findByIdAndGymIdAndDeletedAtIsNull(request.userId(), gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("User", request.userId()));

        SubscriptionType type = subscriptionTypeRepository.findByIdAndGymId(request.subscriptionTypeId(), gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("SubscriptionType", request.subscriptionTypeId()));

        Course course = null;
        boolean coursesEnabled = entitlementService.isFeatureEnabled(gymId, "COURSES");
        if (type.getType() != SubscriptionTypeEnum.ASSICURAZIONE) {
            if (request.courseId() != null) {
                course = courseRepository.findByIdAndGymIdAndDeletedAtIsNull(request.courseId(), gymId)
                    .orElseThrow(() -> ResourceNotFoundException.of("Course", request.courseId()));
                if (!course.isActive()) {
                    throw new BusinessException("Il corso selezionato non è attivo");
                }
            } else if (type.getCourse() != null) {
                Course defaultCourse = type.getCourse();
                if (defaultCourse.getDeletedAt() == null && defaultCourse.isActive()) {
                    course = defaultCourse;
                } else if (coursesEnabled) {
                    throw new BusinessException("Il corso associato al piano non è più attivo. Seleziona un altro corso.");
                }
            } else if (coursesEnabled) {
                throw new BusinessException("È necessario selezionare un corso per questo abbonamento");
            }
        }

        // calculate end date
        LocalDate endDate = request.endDate() != null
            ? request.endDate()
            : calculateEndDate(type, request.startDate());

        if (endDate.isBefore(request.startDate())) {
            throw new BusinessException("La data di scadenza non può essere precedente alla data di inizio");
        }

        StaffUser staffUser = staffUserRepository.findById(staffId).orElse(null);

        BigDecimal grossAmount = request.price();
        if (grossAmount == null || grossAmount.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException("Il prezzo dell'abbonamento non può essere negativo");
        }
        BigDecimal discountAmount = request.discountAmount() != null
            ? request.discountAmount()
            : BigDecimal.ZERO;
        if (discountAmount.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException("Lo sconto non può essere negativo");
        }
        if (discountAmount.compareTo(grossAmount) > 0) {
            throw new BusinessException("Lo sconto non può superare il prezzo dell'abbonamento");
        }
        BigDecimal netAmount = grossAmount.subtract(discountAmount);

        Integer totalEntries = null;
        Integer remainingEntries = null;
        if (type.getType() == com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum.PACCHETTO) {
            totalEntries = request.totalEntries() != null ? request.totalEntries() : type.getTotalEntries();
            remainingEntries = totalEntries;
        }

        boolean isPaid = request.paid() == null || request.paid();

        Subscription subscription = Subscription.builder()
            .user(user)
            .subscriptionType(type)
            .course(course)
            .startDate(request.startDate())
            .endDate(endDate)
            .price(netAmount)
            .notes(request.notes())
            .createdBy(staffUser)
            .totalEntries(totalEntries)
            .remainingEntries(remainingEntries)
            .paid(isPaid)
            .build();

        Subscription saved = subscriptionRepository.save(subscription);

        if (isPaid) {
            // auto-create payment on creation date (not start date)
            Gym gym = gymRepository.findById(gymId).orElseThrow();
            PaymentMethod method = request.paymentMethod() != null ? request.paymentMethod() : PaymentMethod.CASH;
            String paymentNotes = "Incasso automatico per abbonamento: " + type.getName();
            if (request.notes() != null && !request.notes().isBlank()) {
                paymentNotes += " - " + request.notes().trim();
            }
            Payment payment = Payment.builder()
                .gym(gym)
                .user(user)
                .subscription(saved)
                .amount(netAmount)
                .grossAmount(grossAmount)
                .discountAmount(discountAmount)
                .method(method)
                .type(PaymentType.INCOME)
                .paymentDate(LocalDate.now())
                .notes(paymentNotes)
                .createdBy(staffUser)
                .build();
            Payment savedPayment = paymentRepository.save(payment);

            // Auto-generate ASD receipt and upload to MinIO
            try {
                receiptService.createReceiptForSubscription(saved, savedPayment);
            } catch (Exception e) {
                log.error("Errore durante la generazione della ricevuta per l'abbonamento {}", saved.getId(), e);
            }
        }

        auditService.log("SUBSCRIPTION_CREATED", "Subscription", saved.getId().toString());
        return saved;
    }

    @Transactional(readOnly = true)
    public com.gymflow.app.subscriptions.dto.SubscriptionResponse toResponse(Subscription subscription) {
        if (subscription == null) return null;
        Subscription resolved = subscription.getId() != null
            ? subscriptionRepository.findById(subscription.getId()).orElse(subscription)
            : subscription;
        Receipt receipt = receiptRepository.findFirstBySubscriptionIdAndDeletedAtIsNullOrderByCreatedAtDesc(resolved.getId()).orElse(null);
        UUID receiptId = receipt != null ? receipt.getId() : null;
        String formattedNumber = receipt != null ? receipt.getReceiptFormattedNumber() : null;

        List<Payment> payments = paymentRepository.findBySubscriptionIdAndDeletedAtIsNull(resolved.getId());
        Payment payment = payments.stream()
            .sorted((a, b) -> {
                if (a.getPaymentDate() == null && b.getPaymentDate() == null) return 0;
                if (a.getPaymentDate() == null) return 1;
                if (b.getPaymentDate() == null) return -1;
                return b.getPaymentDate().compareTo(a.getPaymentDate());
            })
            .findFirst()
            .orElse(null);

        com.gymflow.app.payments.entity.PaymentMethod paymentMethod = payment != null ? payment.getMethod() : null;
        LocalDate paymentDate = payment != null ? payment.getPaymentDate() : null;
        Boolean canEditPaymentMethod = payment == null || payment.getPaymentDate() == null
            || !payment.getPaymentDate().isBefore(LocalDate.now().minusDays(30));

        return com.gymflow.app.subscriptions.dto.SubscriptionResponse.from(
            resolved, receiptId, formattedNumber, paymentMethod, paymentDate, canEditPaymentMethod
        );
    }

    @Transactional(readOnly = true)
    public List<Subscription> listByUser(UUID userId) {
        return subscriptionRepository.findByUserIdAndUserGymIdAndDeletedAtIsNullOrderByStartDateDesc(userId, currentGymId());
    }

    @Transactional
    public Subscription update(UUID id, SubscriptionUpdateRequest request) {
        UUID gymId = currentGymId();
        Subscription sub = subscriptionRepository.findById(id)
            .orElseThrow(() -> ResourceNotFoundException.of("Subscription", id));

        if (!sub.getUser().getGym().getId().equals(gymId) || sub.getDeletedAt() != null) {
            throw ResourceNotFoundException.of("Subscription", id);
        }

        if (request.subscriptionTypeId() != null && !request.subscriptionTypeId().equals(sub.getSubscriptionType().getId())) {
            SubscriptionType type = subscriptionTypeRepository.findByIdAndGymId(request.subscriptionTypeId(), gymId)
                .orElseThrow(() -> ResourceNotFoundException.of("SubscriptionType", request.subscriptionTypeId()));
            sub.setSubscriptionType(type);
        }

        if (sub.getSubscriptionType().getType() == SubscriptionTypeEnum.ASSICURAZIONE) {
            sub.setCourse(null);
        } else if (request.courseId() != null) {
            Course course = courseRepository.findByIdAndGymIdAndDeletedAtIsNull(request.courseId(), gymId)
                .orElseThrow(() -> ResourceNotFoundException.of("Course", request.courseId()));
            boolean isDifferentCourse = sub.getCourse() == null || !course.getId().equals(sub.getCourse().getId());
            if (isDifferentCourse && !course.isActive()) {
                throw new BusinessException("Il corso selezionato non è attivo");
            }
            sub.setCourse(course);
        }

        if (entitlementService.isFeatureEnabled(gymId, "COURSES")
                && sub.getSubscriptionType().getType() != SubscriptionTypeEnum.ASSICURAZIONE
                && sub.getCourse() == null) {
            throw new BusinessException("È necessario associare un corso a questo abbonamento");
        }

        LocalDate newEndDate = request.endDate() != null
            ? request.endDate()
            : calculateEndDate(sub.getSubscriptionType(), request.startDate());
        if (newEndDate.isBefore(request.startDate())) {
            throw new BusinessException("La data di scadenza non può essere precedente alla data di inizio");
        }

        if (request.price() != null && request.price().compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException("Il prezzo dell'abbonamento non può essere negativo");
        }
        if (request.totalEntries() != null && request.totalEntries() < 0) {
            throw new BusinessException("Il numero totale di ingressi non può essere negativo");
        }
        if (request.remainingEntries() != null && request.remainingEntries() < 0) {
            throw new BusinessException("Gli ingressi residui non possono essere negativi");
        }

        sub.setStartDate(request.startDate());
        sub.setEndDate(newEndDate);

        if (request.price() != null) {
            sub.setPrice(request.price());
        }
        if (request.notes() != null) {
            sub.setNotes(request.notes());
        }
        if (request.totalEntries() != null) {
            sub.setTotalEntries(request.totalEntries());
        }
        if (request.remainingEntries() != null) {
            sub.setRemainingEntries(request.remainingEntries());
        }

        if (request.paymentMethod() != null) {
            List<Payment> payments = paymentRepository.findBySubscriptionIdAndDeletedAtIsNull(sub.getId());
            for (Payment payment : payments) {
                if (payment.getMethod() != request.paymentMethod()) {
                    if (payment.getPaymentDate() != null && payment.getPaymentDate().isBefore(LocalDate.now().minusDays(30))) {
                        throw new BusinessException("Non è possibile modificare il metodo di pagamento: il pagamento risale a più di 30 giorni fa (" + payment.getPaymentDate() + ").");
                    }
                    payment.setMethod(request.paymentMethod());
                    paymentRepository.save(payment);
                    auditService.log("PAYMENT_METHOD_UPDATED", "Payment", payment.getId().toString());
                }
            }

            Receipt receipt = receiptRepository.findFirstBySubscriptionIdAndDeletedAtIsNullOrderByCreatedAtDesc(sub.getId()).orElse(null);
            if (receipt != null && receipt.getPaymentMethod() != request.paymentMethod()) {
                receipt.setPaymentMethod(request.paymentMethod());
                receiptRepository.save(receipt);
            }
        }

        boolean paidChanged = request.paid() != null && request.paid() != sub.isPaid();
        if (paidChanged) {
            sub.setPaid(request.paid());
        }

        Subscription saved = subscriptionRepository.save(sub);
        if (paidChanged) {
            applyPaidStatusTransition(saved, request.paid(), request.paymentMethod(), gymId, currentStaffId());
        }
        if (saved.getCourse() != null) {
            saved.getCourse().getName();
            if (saved.getCourse().getCourseType() != null) {
                saved.getCourse().getCourseType().getName();
            }
        }
        auditService.log("SUBSCRIPTION_UPDATED", "Subscription", saved.getId().toString());
        return saved;
    }

    @Transactional
    public Subscription updatePaidStatus(UUID id, boolean paid, PaymentMethod paymentMethod) {
        UUID gymId = currentGymId();
        Subscription sub = subscriptionRepository.findById(id)
            .orElseThrow(() -> ResourceNotFoundException.of("Subscription", id));

        if (!sub.getUser().getGym().getId().equals(gymId) || sub.getDeletedAt() != null) {
            throw ResourceNotFoundException.of("Subscription", id);
        }

        if (paid == sub.isPaid()) {
            return sub;
        }

        sub.setPaid(paid);
        Subscription saved = subscriptionRepository.save(sub);
        applyPaidStatusTransition(saved, paid, paymentMethod, gymId, currentStaffId());
        return saved;
    }

    private void applyPaidStatusTransition(
        Subscription sub,
        boolean paid,
        PaymentMethod paymentMethod,
        UUID gymId,
        UUID staffId
    ) {
        if (paid) {
            if (paymentRepository.findBySubscriptionIdAndDeletedAtIsNull(sub.getId()).isEmpty()) {
                Gym gym = gymRepository.findById(gymId).orElseThrow();
                StaffUser staffUser = staffUserRepository.findById(staffId).orElse(null);
                PaymentMethod method = paymentMethod != null ? paymentMethod : PaymentMethod.CASH;
                Payment payment = Payment.builder()
                    .gym(gym)
                    .user(sub.getUser())
                    .subscription(sub)
                    .amount(sub.getPrice())
                    .grossAmount(sub.getPrice())
                    .discountAmount(BigDecimal.ZERO)
                    .method(method)
                    .type(PaymentType.INCOME)
                    .paymentDate(LocalDate.now())
                    .notes("Saldo abbonamento: " + sub.getSubscriptionType().getName())
                    .createdBy(staffUser)
                    .build();
                Payment savedPayment = paymentRepository.save(payment);
                try {
                    receiptService.createReceiptForSubscription(sub, savedPayment);
                } catch (Exception e) {
                    log.error("Errore durante la generazione della ricevuta per l'abbonamento {}", sub.getId(), e);
                }
            }
        } else {
            LocalDateTime now = LocalDateTime.now();
            for (Payment p : paymentRepository.findBySubscriptionIdAndDeletedAtIsNull(sub.getId())) {
                p.setDeletedAt(now);
                paymentRepository.save(p);
            }
            for (Receipt r : receiptRepository.findBySubscriptionIdAndDeletedAtIsNull(sub.getId())) {
                r.setDeletedAt(now);
                receiptRepository.save(r);
            }
        }
        auditService.log("SUBSCRIPTION_PAID_UPDATED", "Subscription", sub.getId().toString());
    }

    @Transactional
    public void delete(UUID id) {
        delete(id, false);
    }

    @Transactional
    public void delete(UUID id, boolean deletePayment) {
        UUID gymId = currentGymId();
        Subscription sub = subscriptionRepository.findById(id)
            .orElseThrow(() -> ResourceNotFoundException.of("Subscription", id));

        if (!sub.getUser().getGym().getId().equals(gymId)) {
            throw ResourceNotFoundException.of("Subscription", id);
        }
        if (sub.getDeletedAt() != null) {
            return;
        }

        LocalDateTime now = LocalDateTime.now();
        sub.setDeletedAt(now);
        subscriptionRepository.save(sub);
        auditService.log("SUBSCRIPTION_DELETED", "Subscription", id.toString());

        if (deletePayment) {
            List<Payment> payments = paymentRepository.findBySubscriptionIdAndDeletedAtIsNull(id);
            for (Payment p : payments) {
                p.setDeletedAt(now);
                paymentRepository.save(p);
                auditService.log("PAYMENT_DELETED", "Payment", p.getId().toString());
            }

            List<Receipt> receipts = receiptRepository.findBySubscriptionIdAndDeletedAtIsNull(id);
            for (Receipt r : receipts) {
                r.setDeletedAt(now);
                receiptRepository.save(r);
                auditService.log("RECEIPT_DELETED", "Receipt", r.getId().toString());
            }
        }
    }

    @Transactional
    public Subscription applyStopAndGo(UUID id, com.gymflow.app.subscriptions.dto.StopAndGoRequest request) {
        UUID gymId = currentGymId();
        UUID staffId = currentStaffId();

        Subscription sub = subscriptionRepository.findById(id)
            .orElseThrow(() -> ResourceNotFoundException.of("Subscription", id));

        if (!sub.getUser().getGym().getId().equals(gymId) || sub.getDeletedAt() != null) {
            throw ResourceNotFoundException.of("Subscription", id);
        }

        if (!sub.isAnnual()) {
            throw new BusinessException("Stop&Go è applicabile solo ed esclusivamente agli abbonamenti annuali.");
        }

        if (sub.isExpired()) {
            throw new BusinessException("Impossibile applicare Stop&Go ad un abbonamento scaduto.");
        }

        if (sub.isStopAndGoApplied()) {
            throw new BusinessException("Stop&Go è già stato applicato a questo abbonamento.");
        }

        LocalDate startDate = request != null && request.startDate() != null ? request.startDate() : LocalDate.now();
        LocalDate endDate = startDate.plusMonths(1).minusDays(1);

        sub.setSuspendedFrom(startDate);
        sub.setSuspendedTo(endDate);
        sub.setStopAndGoApplied(true);
        // Extend end date by 1 month
        sub.setEndDate(sub.getEndDate().plusMonths(1));

        String noteAppend = "[Stop&Go: sospeso dal " + startDate + " al " + endDate + ", scadenza prorogata al " + sub.getEndDate() + "]";
        sub.setNotes(sub.getNotes() != null && !sub.getNotes().isBlank()
            ? sub.getNotes() + " " + noteAppend
            : noteAppend);

        Subscription saved = subscriptionRepository.save(sub);

        StaffUser staffUser = staffUserRepository.findById(staffId).orElse(null);
        Gym gym = gymRepository.findById(gymId).orElseThrow();

        BigDecimal stopAndGoPrice = resolveStopAndGoPrice(gymId);
        Payment payment = Payment.builder()
            .gym(gym)
            .user(sub.getUser())
            .subscription(saved)
            .amount(stopAndGoPrice)
            .grossAmount(stopAndGoPrice)
            .discountAmount(BigDecimal.ZERO)
            .method(request != null && request.paymentMethod() != null ? request.paymentMethod() : com.gymflow.app.payments.entity.PaymentMethod.CASH)
            .type(PaymentType.INCOME)
            .paymentDate(LocalDate.now())
            .notes("Incasso Stop&Go " + stopAndGoPrice + "€ - sospensione 1 mese per abbonamento annuale: " + sub.getSubscriptionType().getName())
            .createdBy(staffUser)
            .build();
        paymentRepository.save(payment);

        auditService.log("STOP_AND_GO_APPLIED", "Subscription", saved.getId().toString());
        return saved;
    }

    private BigDecimal resolveStopAndGoPrice(UUID gymId) {
        BigDecimal defaultPrice = new BigDecimal("9.90");
        Object raw = gymSettingsService.getSettings(gymId).get("stopAndGoPrice");
        if (raw == null) {
            return defaultPrice;
        }
        try {
            BigDecimal val = raw instanceof BigDecimal bd ? bd : new BigDecimal(raw.toString().trim());
            return val.compareTo(BigDecimal.ZERO) >= 0 ? val : defaultPrice;
        } catch (NumberFormatException e) {
            return defaultPrice;
        }
    }


    private LocalDate calculateEndDate(SubscriptionType type, LocalDate startDate) {
        if (type.getForcedExpiry() != null) {
            return type.getForcedExpiry();
        }
        if (type.getValidityDays() != null) {
            return startDate.plusDays(type.getValidityDays());
        }
        throw new BusinessException("Il piano di abbonamento non ha una validità configurata");
    }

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
