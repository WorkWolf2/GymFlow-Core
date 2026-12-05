package com.gymflow.app.courses.service;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.courses.dto.CourseTypeRequest;
import com.gymflow.app.courses.dto.CourseTypeResponse;
import com.gymflow.app.courses.entity.CourseType;
import com.gymflow.app.courses.repository.CourseRepository;
import com.gymflow.app.courses.repository.CourseTypeRepository;
import com.gymflow.app.platform.service.EntitlementService;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.shared.service.RealtimeEventService;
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
public class CourseTypeService {

    private static final String FEATURE_COURSES = "COURSES";
    private static final String DEFAULT_COLOR = "#6366f1";

    private final CourseTypeRepository courseTypeRepository;
    private final CourseRepository courseRepository;
    private final GymRepository gymRepository;
    private final EntitlementService entitlementService;
    private final AuditService auditService;
    private final RealtimeEventService realtimeEventService;

    @Transactional(readOnly = true)
    public List<CourseTypeResponse> list(UUID gymId, boolean activeOnly) {
        entitlementService.requireFeature(gymId, FEATURE_COURSES);
        List<CourseType> types = activeOnly
            ? courseTypeRepository.findByGymIdAndActiveTrueAndDeletedAtIsNullOrderByNameAsc(gymId)
            : courseTypeRepository.findByGymIdAndDeletedAtIsNullOrderByNameAsc(gymId);
        return types.stream().map(CourseTypeResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public CourseTypeResponse getById(UUID id, UUID gymId) {
        entitlementService.requireFeature(gymId, FEATURE_COURSES);
        return CourseTypeResponse.from(findOwned(id, gymId));
    }

    @Transactional
    public CourseTypeResponse create(UUID gymId, CourseTypeRequest request) {
        entitlementService.requireFeature(gymId, FEATURE_COURSES);
        String name = request.name().trim();
        if (courseTypeRepository.existsByNameIgnoreCaseAndGymIdAndDeletedAtIsNull(name, gymId)) {
            throw new BusinessException("Esiste già una tipologia di corso con questo nome");
        }

        Gym gym = gymRepository.findById(gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("Gym", gymId));

        CourseType entity = CourseType.builder()
            .gym(gym)
            .name(name)
            .description(normalizeText(request.description()))
            .color(resolveColor(request.color(), DEFAULT_COLOR))
            .active(request.active() != null ? request.active() : true)
            .build();

        CourseType saved = courseTypeRepository.save(entity);
        auditService.log("COURSE_TYPE_CREATED", "CourseType", saved.getId().toString());
        realtimeEventService.publish(gymId, "COURSE_TYPE", "CREATED", saved.getId());
        return CourseTypeResponse.from(saved);
    }

    @Transactional
    public CourseTypeResponse update(UUID id, UUID gymId, CourseTypeRequest request) {
        entitlementService.requireFeature(gymId, FEATURE_COURSES);
        CourseType entity = findOwned(id, gymId);

        String name = request.name().trim();
        if (courseTypeRepository.existsByNameIgnoreCaseAndGymIdAndDeletedAtIsNullAndIdNot(name, gymId, id)) {
            throw new BusinessException("Esiste già una tipologia di corso con questo nome");
        }

        entity.setName(name);
        entity.setDescription(normalizeText(request.description()));
        if (request.color() != null && !request.color().isBlank()) {
            entity.setColor(request.color().trim());
        }
        if (request.active() != null) {
            entity.setActive(request.active());
        }

        CourseType saved = courseTypeRepository.save(entity);
        auditService.log("COURSE_TYPE_UPDATED", "CourseType", saved.getId().toString());
        realtimeEventService.publish(gymId, "COURSE_TYPE", "UPDATED", saved.getId());
        return CourseTypeResponse.from(saved);
    }

    @Transactional
    public void delete(UUID id, UUID gymId) {
        entitlementService.requireFeature(gymId, FEATURE_COURSES);
        CourseType entity = findOwned(id, gymId);

        if (courseRepository.existsByCourseTypeIdAndGymIdAndDeletedAtIsNull(id, gymId)) {
            throw new BusinessException("Impossibile eliminare la tipologia: esistono corsi associati");
        }

        entity.setDeletedAt(LocalDateTime.now());
        entity.setActive(false);
        courseTypeRepository.save(entity);
        auditService.log("COURSE_TYPE_DELETED", "CourseType", id.toString());
        realtimeEventService.publish(gymId, "COURSE_TYPE", "DELETED", id);
    }

    private CourseType findOwned(UUID id, UUID gymId) {
        return courseTypeRepository.findByIdAndGymIdAndDeletedAtIsNull(id, gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("CourseType", id));
    }

    private String resolveColor(String color, String fallback) {
        return color != null && !color.isBlank() ? color.trim() : fallback;
    }

    private String normalizeText(String value) {
        return value != null && !value.isBlank() ? value.trim() : null;
    }
}
