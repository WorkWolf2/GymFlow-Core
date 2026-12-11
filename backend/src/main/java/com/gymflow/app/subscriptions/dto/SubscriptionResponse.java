package com.gymflow.app.subscriptions.dto;

import com.gymflow.app.courses.entity.Course;
import com.gymflow.app.courses.entity.CourseType;
import com.gymflow.app.payments.entity.PaymentMethod;
import com.gymflow.app.subscriptions.entity.Subscription;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record SubscriptionResponse(
    UUID id,
    UUID userId,
    SubscriptionTypeResponse subscriptionType,
    LocalDate startDate,
    LocalDate endDate,
    BigDecimal price,
    String notes,
    boolean active,
    LocalDate suspendedFrom,
    LocalDate suspendedTo,
    boolean suspended,
    boolean stopAndGoApplied,
    boolean annual,
    boolean canApplyStopAndGo,
    UUID receiptId,
    String receiptFormattedNumber,
    PaymentMethod paymentMethod,
    LocalDate paymentDate,
    Boolean canEditPaymentMethod,
    Integer totalEntries,
    Integer remainingEntries,
    UUID courseId,
    String courseName,
    String courseTypeName,
    String courseColor,
    boolean paid
) {
    public static SubscriptionResponse from(Subscription subscription) {
        return from(subscription, null, null, null, null, null);
    }

    public static SubscriptionResponse from(Subscription subscription, UUID receiptId, String receiptFormattedNumber) {
        return from(subscription, receiptId, receiptFormattedNumber, null, null, null);
    }

    public static SubscriptionResponse from(Subscription subscription, UUID receiptId, String receiptFormattedNumber,
                                            PaymentMethod paymentMethod, LocalDate paymentDate, Boolean canEditPaymentMethod) {
        boolean isAnnual = subscription.isAnnual();
        boolean notDeleted = subscription.getDeletedAt() == null;
        boolean notExpired = !subscription.isExpired();
        boolean canApply = notDeleted && notExpired && isAnnual && !subscription.isCurrentlySuspended();

        Course course = subscription.getCourse();
        CourseType courseType = course != null ? course.getCourseType() : null;

        return new SubscriptionResponse(
            subscription.getId(),
            subscription.getUser().getId(),
            SubscriptionTypeResponse.from(subscription.getSubscriptionType()),
            subscription.getStartDate(),
            subscription.getEndDate(),
            subscription.getPrice(),
            subscription.getNotes(),
            subscription.isActive(),
            subscription.getSuspendedFrom(),
            subscription.getSuspendedTo(),
            subscription.isCurrentlySuspended(),
            subscription.isStopAndGoApplied(),
            isAnnual,
            canApply,
            receiptId,
            receiptFormattedNumber,
            paymentMethod,
            paymentDate,
            canEditPaymentMethod,
            subscription.getTotalEntries(),
            subscription.getRemainingEntries(),
            course != null ? course.getId() : null,
            course != null ? course.getName() : null,
            courseType != null ? courseType.getName() : null,
            course != null ? course.getColor() : null,
            subscription.isPaid()
        );
    }
}
