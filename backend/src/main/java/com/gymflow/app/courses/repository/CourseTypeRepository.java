package com.gymflow.app.courses.repository;

import com.gymflow.app.courses.entity.CourseType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CourseTypeRepository extends JpaRepository<CourseType, UUID> {

    List<CourseType> findByGymIdAndDeletedAtIsNullOrderByNameAsc(UUID gymId);

    List<CourseType> findByGymIdAndActiveTrueAndDeletedAtIsNullOrderByNameAsc(UUID gymId);

    Optional<CourseType> findByIdAndGymIdAndDeletedAtIsNull(UUID id, UUID gymId);

    boolean existsByNameIgnoreCaseAndGymIdAndDeletedAtIsNull(String name, UUID gymId);

    boolean existsByNameIgnoreCaseAndGymIdAndDeletedAtIsNullAndIdNot(String name, UUID gymId, UUID id);
}
