package com.gymflow.app.reports.controller;


import com.gymflow.app.access.repository.AccessRepository;
import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import com.gymflow.app.members.repository.MedicalCertificateRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.members.entity.MedicalCertificate;
import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.reports.dto.ExpiringItemResponse;
import com.gymflow.app.reports.dto.AdvancedAnalyticsResponse;
import com.gymflow.app.reports.dto.UnpaidSubscriptionResponse;
import com.gymflow.app.members.repository.*;
import com.gymflow.app.subscriptions.repository.*;
import com.gymflow.app.payments.repository.*;
import com.gymflow.app.access.repository.*;
import com.gymflow.app.bookings.repository.*;
import com.gymflow.app.core.gym.*;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.reports.service.AdvancedAnalyticsService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/dashboard")
@PreAuthorize("hasRole('ADMIN') or hasAuthority('DASHBOARD_READ')")
@RequiredArgsConstructor
public class DashboardController {

    private final UserRepository userRepository;
    private final AccessRepository accessRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final PaymentRepository paymentRepository;
    private final MedicalCertificateRepository medicalCertificateRepository;
    private final AdvancedAnalyticsService advancedAnalyticsService;

    @GetMapping("/analytics")
    public ResponseEntity<AdvancedAnalyticsResponse> analytics(@AuthenticationPrincipal StaffUserDetails user) {
        return ResponseEntity.ok(advancedAnalyticsService.calculate(user.getGymId(), LocalDate.now()));
    }

    @GetMapping("/summary")
    public ResponseEntity<DashboardSummary> summary(@AuthenticationPrincipal StaffUserDetails user) {
        UUID gymId = user.getGymId();
        LocalDate today = LocalDate.now();
        LocalDateTime startOfDay = today.atStartOfDay();
        LocalDateTime now = LocalDateTime.now();

        long activeUsers = userRepository.countByGymIdAndActiveTrueAndDeletedAtIsNull(gymId);
        long accessesToday = accessRepository.countByGymIdAndAccessTimeBetween(gymId, startOfDay, now);
        long deniedToday = accessRepository.countByGymIdAndGrantedFalseAndAccessTimeBetween(gymId, startOfDay, now);
        long expiringSubscriptions = subscriptionRepository
            .findExpiringSoon(gymId, today, today.plusDays(7)).size();
        long expiringCerts = medicalCertificateRepository
            .findExpiringSoon(gymId, today, today.plusDays(30)).size();

        BigDecimal todayRevenue = paymentRepository.sumByGymAndDateOnly(gymId, today);
        if (todayRevenue == null) {
            todayRevenue = BigDecimal.ZERO;
        }

        BigDecimal todayExpenses = paymentRepository.sumExpensesByGymAndDate(gymId, today);
        if (todayExpenses == null) {
            todayExpenses = BigDecimal.ZERO;
        }

        long unpaidSubscriptions = subscriptionRepository.countByUserGymIdAndDeletedAtIsNullAndPaidFalse(gymId);

        return ResponseEntity.ok(new DashboardSummary(
            activeUsers, accessesToday, deniedToday,
            expiringSubscriptions, expiringCerts, todayRevenue, todayExpenses,
            unpaidSubscriptions
        ));
    }

    @GetMapping("/expiring-subscriptions")
    @Transactional(readOnly = true)
    public ResponseEntity<List<ExpiringItemResponse>> expiringSubscriptions(
        @AuthenticationPrincipal StaffUserDetails user
    ) {
        UUID gymId = user.getGymId();
        LocalDate today = LocalDate.now();
        List<ExpiringItemResponse> items = subscriptionRepository
            .findExpiringSoon(gymId, today, today.plusDays(7))
            .stream()
            .filter(s -> isActiveUser(s.getUser()))
            .sorted(Comparator.comparing(Subscription::getEndDate))
            .map(s -> new ExpiringItemResponse(
                s.getUser().getId(),
                s.getUser().getFullName(),
                s.getEndDate(),
                s.getSubscriptionType().getName()
            ))
            .toList();
        return ResponseEntity.ok(items);
    }

    @GetMapping("/expiring-certificates")
    @Transactional(readOnly = true)
    public ResponseEntity<List<ExpiringItemResponse>> expiringCertificates(
        @AuthenticationPrincipal StaffUserDetails user
    ) {
        UUID gymId = user.getGymId();
        LocalDate today = LocalDate.now();
        List<ExpiringItemResponse> items = medicalCertificateRepository
            .findExpiringSoon(gymId, today, today.plusDays(30))
            .stream()
            .filter(c -> isActiveUser(c.getUser()))
            .sorted(Comparator.comparing(MedicalCertificate::getExpiryDate))
            .map(c -> new ExpiringItemResponse(
                c.getUser().getId(),
                c.getUser().getFullName(),
                c.getExpiryDate(),
                null
            ))
            .toList();
        return ResponseEntity.ok(items);
    }

    @GetMapping("/unpaid-subscriptions")
    @Transactional(readOnly = true)
    public ResponseEntity<List<UnpaidSubscriptionResponse>> unpaidSubscriptions(
        @AuthenticationPrincipal StaffUserDetails user
    ) {
        UUID gymId = user.getGymId();
        List<UnpaidSubscriptionResponse> items = subscriptionRepository
            .findUnpaidByGymId(gymId)
            .stream()
            .map(s -> new UnpaidSubscriptionResponse(
                s.getId(),
                s.getUser().getId(),
                s.getUser().getFullName(),
                s.getSubscriptionType().getName(),
                s.getPrice(),
                s.getStartDate(),
                s.getEndDate()
            ))
            .toList();
        return ResponseEntity.ok(items);
    }

    private static boolean isActiveUser(User user) {
        return user != null && user.getDeletedAt() == null;
    }

    public record DashboardSummary(
        long activeUsers,
        long accessesToday,
        long deniedToday,
        long expiringSubscriptions,
        long expiringCerts,
        BigDecimal todayRevenue,
        BigDecimal todayExpenses,
        long unpaidSubscriptions
    ) {}
}
