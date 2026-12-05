package com.gymflow.app.courses;

import com.gymflow.app.core.audit.AuditService;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.courses.dto.CourseRequest;
import com.gymflow.app.courses.dto.CourseResponse;
import com.gymflow.app.courses.entity.Course;
import com.gymflow.app.courses.entity.CourseType;
import com.gymflow.app.courses.repository.CourseRepository;
import com.gymflow.app.courses.repository.CourseTypeRepository;
import com.gymflow.app.courses.service.CourseService;
import com.gymflow.app.platform.service.EntitlementService;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.shared.service.RealtimeEventService;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CourseServiceTest {

    @Mock private CourseRepository courseRepository;
    @Mock private CourseTypeRepository courseTypeRepository;
    @Mock private SubscriptionRepository subscriptionRepository;
    @Mock private GymRepository gymRepository;
    @Mock private EntitlementService entitlementService;
    @Mock private AuditService auditService;
    @Mock private RealtimeEventService realtimeEventService;

    @InjectMocks
    private CourseService courseService;

    private UUID gymId;
    private Gym gym;
    private CourseType courseType;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        gym = Gym.builder().id(gymId).name("Gym A").build();
        courseType = CourseType.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .name("Pilates")
            .color("#ec4899")
            .active(true)
            .build();
    }

    @Test
    void list_requiresCoursesFeature() {
        doThrow(new BusinessException("Feature disabled"))
            .when(entitlementService).requireFeature(gymId, "COURSES");

        assertThrows(BusinessException.class, () -> courseService.list(gymId, false, null));
        verifyNoInteractions(courseRepository);
    }

    @Test
    void create_rejectsCrossTenantCourseType() {
        UUID otherTypeId = UUID.randomUUID();
        CourseRequest req = new CourseRequest(otherTypeId, "Reformer", null, "Anna", 10, null, true);
        when(courseTypeRepository.findByIdAndGymIdAndDeletedAtIsNull(otherTypeId, gymId)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> courseService.create(gymId, req));
        verify(courseRepository, never()).save(any());
    }

    @Test
    void create_savesCourseAndInheritsTypeColorWhenOmitted() {
        UUID courseId = UUID.randomUUID();
        CourseRequest req = new CourseRequest(courseType.getId(), "Pilates Mat", "Base", "Anna", 15, null, true);

        when(courseTypeRepository.findByIdAndGymIdAndDeletedAtIsNull(courseType.getId(), gymId))
            .thenReturn(Optional.of(courseType));
        when(courseRepository.existsByNameIgnoreCaseAndGymIdAndDeletedAtIsNull("Pilates Mat", gymId))
            .thenReturn(false);
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(courseRepository.save(any(Course.class))).thenAnswer(inv -> {
            Course c = inv.getArgument(0);
            c.setId(courseId);
            return c;
        });

        CourseResponse res = courseService.create(gymId, req);

        assertEquals(courseId, res.id());
        assertEquals(courseType.getId(), res.courseTypeId());
        assertEquals("Pilates", res.courseTypeName());
        assertEquals("#ec4899", res.color());
        assertEquals(15, res.maxParticipants());
        verify(auditService).log("COURSE_CREATED", "Course", courseId.toString());
        verify(realtimeEventService).publish(gymId, "COURSE", "CREATED", courseId);
    }

    @Test
    void update_rejectsCrossTenantCourse() {
        UUID courseId = UUID.randomUUID();
        CourseRequest req = new CourseRequest(courseType.getId(), "Pilates Mat", null, null, 10, "#6366f1", true);
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(courseId, gymId)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> courseService.update(courseId, gymId, req));
        verify(courseRepository, never()).save(any());
    }

    @Test
    void delete_rejectsWhenSubscriptionsExist() {
        UUID courseId = UUID.randomUUID();
        Course course = Course.builder().id(courseId).gym(gym).courseType(courseType).name("Pilates Mat").active(true).build();
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(courseId, gymId)).thenReturn(Optional.of(course));
        when(subscriptionRepository.existsByCourseIdAndGymIdAndDeletedAtIsNull(courseId, gymId)).thenReturn(true);

        assertThrows(BusinessException.class, () -> courseService.delete(courseId, gymId));
        verify(courseRepository, never()).save(any());
    }

    @Test
    void delete_softDeletesCourse() {
        UUID courseId = UUID.randomUUID();
        Course course = Course.builder().id(courseId).gym(gym).courseType(courseType).name("Pilates Mat").active(true).build();
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(courseId, gymId)).thenReturn(Optional.of(course));
        when(subscriptionRepository.existsByCourseIdAndGymIdAndDeletedAtIsNull(courseId, gymId)).thenReturn(false);

        courseService.delete(courseId, gymId);

        assertNotNull(course.getDeletedAt());
        assertFalse(course.isActive());
        verify(courseRepository).save(course);
        verify(auditService).log("COURSE_DELETED", "Course", courseId.toString());
        verify(realtimeEventService).publish(gymId, "COURSE", "DELETED", courseId);
    }
}
