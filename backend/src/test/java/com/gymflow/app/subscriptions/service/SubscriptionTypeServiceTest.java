package com.gymflow.app.subscriptions.service;

import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.courses.entity.Course;
import com.gymflow.app.courses.repository.CourseRepository;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.shared.service.RealtimeEventService;
import com.gymflow.app.subscriptions.dto.SubscriptionTypeRequest;
import com.gymflow.app.subscriptions.dto.SubscriptionTypeResponse;
import com.gymflow.app.subscriptions.entity.SubscriptionType;
import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;
import com.gymflow.app.subscriptions.repository.SubscriptionTypeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SubscriptionTypeServiceTest {

    @Mock private SubscriptionTypeRepository subscriptionTypeRepository;
    @Mock private GymRepository gymRepository;
    @Mock private CourseRepository courseRepository;
    @Mock private RealtimeEventService realtimeEventService;

    @InjectMocks
    private SubscriptionTypeService subscriptionTypeService;

    private UUID gymId;
    private Gym gym;

    @BeforeEach
    void setUp() {
        gymId = UUID.randomUUID();
        gym = Gym.builder().id(gymId).name("Gym A").build();
    }

    @Test
    void create_associatesActiveCourseAndMapsResponseFields() {
        UUID courseId = UUID.randomUUID();
        Course course = Course.builder()
            .id(courseId)
            .gym(gym)
            .name("CrossFit")
            .color("#ef4444")
            .active(true)
            .build();

        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(courseId, gymId)).thenReturn(Optional.of(course));
        when(subscriptionTypeRepository.save(any(SubscriptionType.class))).thenAnswer(inv -> {
            SubscriptionType st = inv.getArgument(0);
            st.setId(UUID.randomUUID());
            return st;
        });

        SubscriptionTypeRequest req = new SubscriptionTypeRequest(
            "Mensile CrossFit", SubscriptionTypeEnum.ABBONAMENTO, new BigDecimal("80.00"),
            30, null, null, "Desc", "#6366f1", true, courseId
        );

        SubscriptionTypeResponse res = subscriptionTypeService.create(gymId, req);

        assertEquals(courseId, res.courseId());
        assertEquals("CrossFit", res.courseName());
        assertEquals("#ef4444", res.courseColor());
        verify(realtimeEventService).publish(gymId, "SUBSCRIPTION_TYPE", "CREATED", res.id());
    }

    @Test
    void create_rejectsCrossTenantCourseId() {
        UUID otherCourseId = UUID.randomUUID();
        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(otherCourseId, gymId)).thenReturn(Optional.empty());

        SubscriptionTypeRequest req = new SubscriptionTypeRequest(
            "Mensile", SubscriptionTypeEnum.ABBONAMENTO, new BigDecimal("80.00"),
            30, null, null, "Desc", "#6366f1", true, otherCourseId
        );

        assertThrows(ResourceNotFoundException.class, () -> subscriptionTypeService.create(gymId, req));
        verify(subscriptionTypeRepository, never()).save(any());
    }

    @Test
    void create_rejectsInactiveCourse() {
        UUID courseId = UUID.randomUUID();
        Course inactive = Course.builder()
            .id(courseId)
            .gym(gym)
            .name("Pilates")
            .active(false)
            .build();

        when(gymRepository.findById(gymId)).thenReturn(Optional.of(gym));
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(courseId, gymId)).thenReturn(Optional.of(inactive));

        SubscriptionTypeRequest req = new SubscriptionTypeRequest(
            "Mensile", SubscriptionTypeEnum.ABBONAMENTO, new BigDecimal("80.00"),
            30, null, null, "Desc", "#6366f1", true, courseId
        );

        assertThrows(BusinessException.class, () -> subscriptionTypeService.create(gymId, req));
        verify(subscriptionTypeRepository, never()).save(any());
    }

    @Test
    void update_allowsKeepingAlreadyAssignedInactiveCourseAndClearsForAssicurazione() {
        UUID typeId = UUID.randomUUID();
        UUID courseId = UUID.randomUUID();
        Course inactiveCourse = Course.builder()
            .id(courseId)
            .gym(gym)
            .name("Pilates")
            .color("#10b981")
            .active(false)
            .build();
        SubscriptionType existing = SubscriptionType.builder()
            .id(typeId)
            .gym(gym)
            .name("Mensile")
            .type(SubscriptionTypeEnum.ABBONAMENTO)
            .basePrice(new BigDecimal("50.00"))
            .course(inactiveCourse)
            .build();

        when(subscriptionTypeRepository.findByIdAndGymId(typeId, gymId)).thenReturn(Optional.of(existing));
        when(courseRepository.findByIdAndGymIdAndDeletedAtIsNull(courseId, gymId)).thenReturn(Optional.of(inactiveCourse));
        when(subscriptionTypeRepository.save(any(SubscriptionType.class))).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionTypeRequest keepReq = new SubscriptionTypeRequest(
            "Mensile Aggiornato", SubscriptionTypeEnum.ABBONAMENTO, new BigDecimal("55.00"),
            30, null, null, "Desc", "#6366f1", true, courseId
        );

        SubscriptionTypeResponse kept = subscriptionTypeService.update(typeId, gymId, keepReq);
        assertEquals(courseId, kept.courseId());

        SubscriptionTypeRequest insuranceReq = new SubscriptionTypeRequest(
            "Assicurazione", SubscriptionTypeEnum.ASSICURAZIONE, new BigDecimal("25.00"),
            365, null, null, null, "#6366f1", true, courseId
        );

        SubscriptionTypeResponse cleared = subscriptionTypeService.update(typeId, gymId, insuranceReq);
        assertNull(cleared.courseId());
        assertNull(cleared.courseName());
        assertNull(cleared.courseColor());
    }
}
