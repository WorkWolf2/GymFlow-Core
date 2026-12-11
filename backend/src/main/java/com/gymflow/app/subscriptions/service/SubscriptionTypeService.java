package com.gymflow.app.subscriptions.service;

import com.gymflow.app.courses.entity.Course;
import com.gymflow.app.courses.repository.CourseRepository;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.service.RealtimeEventService;
import com.gymflow.app.subscriptions.entity.SubscriptionType;
import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;
import com.gymflow.app.subscriptions.dto.SubscriptionTypeRequest;
import com.gymflow.app.subscriptions.dto.SubscriptionTypeResponse;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.subscriptions.repository.SubscriptionTypeRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class SubscriptionTypeService {

    private final SubscriptionTypeRepository subscriptionTypeRepository;
    private final GymRepository gymRepository;
    private final CourseRepository courseRepository;
    private final RealtimeEventService realtimeEventService;

    @Transactional(readOnly = true)
    @Cacheable(value = "subscriptionTypes", key = "#gymId.toString() + '-' + (#type != null ? #type.name() : 'ALL')")
    public List<SubscriptionTypeResponse> list(UUID gymId, SubscriptionTypeEnum type) {
        log.debug("Fetching subscription types from DB for gymId={} and type={}", gymId, type);
        return (type != null
            ? subscriptionTypeRepository.findByGymIdAndTypeAndActiveTrueOrderByNameAsc(gymId, type)
            : subscriptionTypeRepository.findByGymIdAndActiveTrueOrderByNameAsc(gymId))
            .stream()
            .map(SubscriptionTypeResponse::from)
            .toList();
    }

    @Transactional(readOnly = true)
    @Cacheable(value = "subscriptionType", key = "#gymId.toString() + '-' + #id.toString()")
    public SubscriptionTypeResponse getById(UUID id, UUID gymId) {
        log.debug("Fetching subscription type from DB for id={} and gymId={}", id, gymId);
        return SubscriptionTypeResponse.from(findOwned(id, gymId));
    }

    @Transactional
    @Caching(evict = {
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-ALL'"),
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-ABBONAMENTO'"),
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-ASSICURAZIONE'"),
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-PACCHETTO'")
    })
    public SubscriptionTypeResponse create(UUID gymId, SubscriptionTypeRequest request) {
        SubscriptionType type = new SubscriptionType();
        type.setGym(gymRepository.findById(gymId).orElseThrow());
        apply(type, request, gymId);
        SubscriptionType saved = subscriptionTypeRepository.save(type);
        realtimeEventService.publish(gymId, "SUBSCRIPTION_TYPE", "CREATED", saved.getId());
        return SubscriptionTypeResponse.from(saved);
    }

    @Transactional
    @Caching(evict = {
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-ALL'"),
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-ABBONAMENTO'"),
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-ASSICURAZIONE'"),
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-PACCHETTO'"),
        @CacheEvict(value = "subscriptionType", key = "#gymId.toString() + '-' + #id.toString()")
    })
    public SubscriptionTypeResponse update(UUID id, UUID gymId, SubscriptionTypeRequest request) {
        SubscriptionType type = findOwned(id, gymId);
        apply(type, request, gymId);
        SubscriptionType saved = subscriptionTypeRepository.save(type);
        realtimeEventService.publish(gymId, "SUBSCRIPTION_TYPE", "UPDATED", saved.getId());
        return SubscriptionTypeResponse.from(saved);
    }

    @Transactional
    @Caching(evict = {
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-ALL'"),
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-ABBONAMENTO'"),
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-ASSICURAZIONE'"),
        @CacheEvict(value = "subscriptionTypes", key = "#gymId.toString() + '-PACCHETTO'"),
        @CacheEvict(value = "subscriptionType", key = "#gymId.toString() + '-' + #id.toString()")
    })
    public void delete(UUID id, UUID gymId) {
        SubscriptionType type = findOwned(id, gymId);
        type.setActive(false);
        subscriptionTypeRepository.save(type);
        realtimeEventService.publish(gymId, "SUBSCRIPTION_TYPE", "DELETED", id);
    }

    @Transactional(readOnly = true)
    public SubscriptionType findOwned(UUID id, UUID gymId) {
        return subscriptionTypeRepository.findByIdAndGymId(id, gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("SubscriptionType", id));
    }

    private void apply(SubscriptionType type, SubscriptionTypeRequest request, UUID gymId) {
        type.setName(request.name());
        type.setType(request.type() != null ? request.type() : SubscriptionTypeEnum.ABBONAMENTO);
        type.setBasePrice(request.defaultPrice() != null ? request.defaultPrice() : BigDecimal.ZERO);
        type.setValidityDays(request.validityDays());
        type.setForcedExpiry(request.forcedExpiry());
        type.setTotalEntries(request.totalEntries());
        type.setDescription(request.description());
        type.setColor(request.color() != null && !request.color().isBlank() ? request.color() : "#6366f1");
        type.setActive(request.active() == null || request.active());

        if (request.courseId() != null
                && (request.type() == null || request.type() != SubscriptionTypeEnum.ASSICURAZIONE)) {
            Course course = courseRepository.findByIdAndGymIdAndDeletedAtIsNull(request.courseId(), gymId)
                .orElseThrow(() -> ResourceNotFoundException.of("Course", request.courseId()));
            if (!course.isActive()
                    && (type.getCourse() == null || !course.getId().equals(type.getCourse().getId()))) {
                throw new BusinessException("Il corso selezionato non è attivo");
            }
            type.setCourse(course);
        } else {
            type.setCourse(null);
        }
    }
}
