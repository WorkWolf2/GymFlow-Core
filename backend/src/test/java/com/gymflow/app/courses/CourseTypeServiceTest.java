package com.gymflow.app.courses;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.courses.dto.CourseTypeRequest;
import com.gymflow.app.courses.dto.CourseTypeResponse;
import com.gymflow.app.courses.entity.CourseType;
import com.gymflow.app.courses.repository.CourseRepository;
import com.gymflow.app.courses.repository.CourseTypeRepository;
import com.gymflow.app.courses.service.CourseTypeService;
import com.gymflow.app.platform.service.EntitlementService;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.shared.service.RealtimeEventService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CourseTypeServiceTest {

    @Mock private CourseTypeRepository courseTypeRepository;
    @Mock private CourseRepository courseRepository;
    @Mock private GymRepository gymRepository;
    @Mock private EntitlementService entitlementService;
    @Mock private AuditService auditService;
    @Mock private RealtimeEventService realtimeEventService;

    @InjectMocks
    private CourseTypeService courseTypeService;

    private UUID gymId;
    private Gym gym;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        gym = Gym.builder().id(gymId).name("Gym A").build();
    }

    @Test
    void list_requiresCoursesFeature() {
        doThrow(new BusinessException("Feature disabled"))
            .when(entitlementService).requireFeature(gymId, "COURSES");

        assertThrows(BusinessException.class, () -> courseTypeService.list(gymId, false));
        verifyNoInteractions(courseTypeRepository);
    }

    @Test
    void create_savesCourseTypeAndPublishesEvents() {
        UUID id = UUID.randomUUID();
        CourseTypeRequest req = new CourseTypeRequest("Pilates", "Corso posturale", "#10b981", true);

        when(courseTypeRepository.existsByNameIgnoreCaseAndGymIdAndDeletedAtIsNull("Pilates", gymId)).thenReturn(false);
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(courseTypeRepository.save(any(CourseType.class))).thenAnswer(inv -> {
            CourseType ct = inv.getArgument(0);
            ct.setId(id);
            return ct;
        });

        CourseTypeResponse res = courseTypeService.create(gymId, req);

        assertEquals(id, res.id());
        assertEquals("Pilates", res.name());
        assertEquals("#10b981", res.color());
        assertTrue(res.active());
        verify(entitlementService).requireFeature(gymId, "COURSES");
        verify(auditService).log("COURSE_TYPE_CREATED", "CourseType", id.toString());
        verify(realtimeEventService).publish(gymId, "COURSE_TYPE", "CREATED", id);
    }

    @Test
    void create_rejectsDuplicateName() {
        CourseTypeRequest req = new CourseTypeRequest("Yoga", null, null, null);
        when(courseTypeRepository.existsByNameIgnoreCaseAndGymIdAndDeletedAtIsNull("Yoga", gymId)).thenReturn(true);

        assertThrows(BusinessException.class, () -> courseTypeService.create(gymId, req));
        verify(courseTypeRepository, never()).save(any());
    }

    @Test
    void update_rejectsCrossTenantCourseType() {
        UUID id = UUID.randomUUID();
        CourseTypeRequest req = new CourseTypeRequest("Yoga", null, "#6366f1", true);
        when(courseTypeRepository.findByIdAndGymIdAndDeletedAtIsNull(id, gymId)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> courseTypeService.update(id, gymId, req));
        verify(courseTypeRepository, never()).save(any());
    }

    @Test
    void delete_rejectsWhenCoursesExist() {
        UUID id = UUID.randomUUID();
        CourseType ct = CourseType.builder().id(id).gym(gym).name("Yoga").active(true).build();
        when(courseTypeRepository.findByIdAndGymIdAndDeletedAtIsNull(id, gymId)).thenReturn(Optional.of(ct));
        when(courseRepository.existsByCourseTypeIdAndGymIdAndDeletedAtIsNull(id, gymId)).thenReturn(true);

        assertThrows(BusinessException.class, () -> courseTypeService.delete(id, gymId));
        verify(courseTypeRepository, never()).save(any());
    }

    @Test
    void delete_softDeletesCourseType() {
        UUID id = UUID.randomUUID();
        CourseType ct = CourseType.builder().id(id).gym(gym).name("Yoga").active(true).build();
        when(courseTypeRepository.findByIdAndGymIdAndDeletedAtIsNull(id, gymId)).thenReturn(Optional.of(ct));
        when(courseRepository.existsByCourseTypeIdAndGymIdAndDeletedAtIsNull(id, gymId)).thenReturn(false);

        courseTypeService.delete(id, gymId);

        assertNotNull(ct.getDeletedAt());
        assertFalse(ct.isActive());
        verify(courseTypeRepository).save(ct);
        verify(auditService).log("COURSE_TYPE_DELETED", "CourseType", id.toString());
        verify(realtimeEventService).publish(gymId, "COURSE_TYPE", "DELETED", id);
    }
}
