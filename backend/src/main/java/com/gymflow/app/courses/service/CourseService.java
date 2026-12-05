package com.gymflow.app.courses.service;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.courses.dto.CourseRequest;
import com.gymflow.app.courses.dto.CourseResponse;
import com.gymflow.app.courses.entity.Course;
import com.gymflow.app.courses.entity.CourseType;
import com.gymflow.app.courses.repository.CourseRepository;
import com.gymflow.app.courses.repository.CourseTypeRepository;
import com.gymflow.app.platform.service.EntitlementService;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.shared.service.RealtimeEventService;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class CourseService {

    private static final String FEATURE_COURSES = "COURSES";
    private static final String DEFAULT_COLOR = "#6366f1";

    private final CourseRepository courseRepository;
    private final CourseTypeRepository courseTypeRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final GymRepository gymRepository;
    private final EntitlementService entitlementService;
    private final AuditService auditService;
    private final RealtimeEventService realtimeEventService;

    @Transactional(readOnly = true)
    public List<CourseResponse> list(UUID gymId, boolean activeOnly, UUID courseTypeId) {
        entitlementService.requireFeature(gymId, FEATURE_COURSES);
        List<Course> courses;
        if (courseTypeId != null) {
            courses = courseRepository.findByGymIdAndCourseTypeIdAndDeletedAtIsNullOrderByNameAsc(gymId, courseTypeId);
            if (activeOnly) {
                courses = courses.stream().filter(Course::isActive).toList();
            }
        } else {
            courses = activeOnly
                ? courseRepository.findByGymIdAndActiveTrueAndDeletedAtIsNullOrderByNameAsc(gymId)
                : courseRepository.findByGymIdAndDeletedAtIsNullOrderByNameAsc(gymId);
        }
        return courses.stream().map(CourseResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public CourseResponse getById(UUID id, UUID gymId) {
        entitlementService.requireFeature(gymId, FEATURE_COURSES);
        return CourseResponse.from(findOwned(id, gymId));
    }

    @Transactional
    public CourseResponse create(UUID gymId, CourseRequest request) {
        entitlementService.requireFeature(gymId, FEATURE_COURSES);
        CourseType courseType = courseTypeRepository.findByIdAndGymIdAndDeletedAtIsNull(request.courseTypeId(), gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("CourseType", request.courseTypeId()));

        String name = request.name().trim();
        if (courseRepository.existsByNameIgnoreCaseAndGymIdAndDeletedAtIsNull(name, gymId)) {
            throw new BusinessException("Esiste già un corso con questo nome");
        }

        Gym gym = gymRepository.findById(gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("Gym", gymId));

        String fallbackColor = courseType.getColor() != null ? courseType.getColor() : DEFAULT_COLOR;
        Course entity = Course.builder()
            .gym(gym)
            .courseType(courseType)
            .name(name)
            .description(normalizeText(request.description()))
            .instructorName(normalizeText(request.instructorName()))
            .maxParticipants(request.maxParticipants())
            .color(resolveColor(request.color(), fallbackColor))
            .active(request.active() != null ? request.active() : true)
            .build();

        Course saved = courseRepository.save(entity);
        auditService.log("COURSE_CREATED", "Course", saved.getId().toString());
        realtimeEventService.publish(gymId, "COURSE", "CREATED", saved.getId());
        return CourseResponse.from(saved);
    }

    @Transactional
    public CourseResponse update(UUID id, UUID gymId, CourseRequest request) {
        entitlementService.requireFeature(gymId, FEATURE_COURSES);
        Course entity = findOwned(id, gymId);

        CourseType courseType = courseTypeRepository.findByIdAndGymIdAndDeletedAtIsNull(request.courseTypeId(), gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("CourseType", request.courseTypeId()));

        String name = request.name().trim();
        if (courseRepository.existsByNameIgnoreCaseAndGymIdAndDeletedAtIsNullAndIdNot(name, gymId, id)) {
            throw new BusinessException("Esiste già un corso con questo nome");
        }

        entity.setCourseType(courseType);
        entity.setName(name);
        entity.setDescription(normalizeText(request.description()));
        entity.setInstructorName(normalizeText(request.instructorName()));
        entity.setMaxParticipants(request.maxParticipants());
        if (request.color() != null && !request.color().isBlank()) {
            entity.setColor(request.color().trim());
        }
        if (request.active() != null) {
            entity.setActive(request.active());
        }

        Course saved = courseRepository.save(entity);
        auditService.log("COURSE_UPDATED", "Course", saved.getId().toString());
        realtimeEventService.publish(gymId, "COURSE", "UPDATED", saved.getId());
        return CourseResponse.from(saved);
    }

    @Transactional
    public void delete(UUID id, UUID gymId) {
        entitlementService.requireFeature(gymId, FEATURE_COURSES);
        Course entity = findOwned(id, gymId);

        if (subscriptionRepository.existsByCourseIdAndGymIdAndDeletedAtIsNull(id, gymId)) {
            throw new BusinessException("Impossibile eliminare il corso: esistono abbonamenti associati");
        }

        entity.setDeletedAt(LocalDateTime.now());
        entity.setActive(false);
        courseRepository.save(entity);
        auditService.log("COURSE_DELETED", "Course", id.toString());
        realtimeEventService.publish(gymId, "COURSE", "DELETED", id);
    }

    private Course findOwned(UUID id, UUID gymId) {
        return courseRepository.findByIdAndGymIdAndDeletedAtIsNull(id, gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("Course", id));
    }

    private String resolveColor(String color, String fallback) {
        return color != null && !color.isBlank() ? color.trim() : fallback;
    }

    private String normalizeText(String value) {
        return value != null && !value.isBlank() ? value.trim() : null;
    }
}
