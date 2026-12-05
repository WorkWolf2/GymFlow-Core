package com.gymflow.app.courses.repository;

import com.gymflow.app.courses.entity.Course;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CourseRepository extends JpaRepository<Course, UUID> {

    @EntityGraph(attributePaths = "courseType")
    List<Course> findByGymIdAndDeletedAtIsNullOrderByNameAsc(UUID gymId);

    @EntityGraph(attributePaths = "courseType")
    List<Course> findByGymIdAndActiveTrueAndDeletedAtIsNullOrderByNameAsc(UUID gymId);

    @EntityGraph(attributePaths = "courseType")
    List<Course> findByGymIdAndCourseTypeIdAndDeletedAtIsNullOrderByNameAsc(UUID gymId, UUID courseTypeId);

    @EntityGraph(attributePaths = "courseType")
    Optional<Course> findByIdAndGymIdAndDeletedAtIsNull(UUID id, UUID gymId);

    boolean existsByCourseTypeIdAndGymIdAndDeletedAtIsNull(UUID courseTypeId, UUID gymId);

    boolean existsByNameIgnoreCaseAndGymIdAndDeletedAtIsNull(String name, UUID gymId);

    boolean existsByNameIgnoreCaseAndGymIdAndDeletedAtIsNullAndIdNot(String name, UUID gymId, UUID id);
}
