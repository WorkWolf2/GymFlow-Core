package com.gymflow.app.courses.controller;

import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.courses.dto.CourseTypeRequest;
import com.gymflow.app.courses.dto.CourseTypeResponse;
import com.gymflow.app.courses.service.CourseTypeService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/course-types")
@RequiredArgsConstructor
public class CourseTypeController {

    private final CourseTypeService courseTypeService;

    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COURSE_READ')")
    public ResponseEntity<List<CourseTypeResponse>> list(
        @AuthenticationPrincipal StaffUserDetails user,
        @RequestParam(required = false, defaultValue = "false") boolean activeOnly
    ) {
        return ResponseEntity.ok(courseTypeService.list(user.getGymId(), activeOnly));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COURSE_READ')")
    public ResponseEntity<CourseTypeResponse> getById(
        @AuthenticationPrincipal StaffUserDetails user,
        @PathVariable UUID id
    ) {
        return ResponseEntity.ok(courseTypeService.getById(id, user.getGymId()));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COURSE_WRITE')")
    public ResponseEntity<CourseTypeResponse> create(
        @AuthenticationPrincipal StaffUserDetails user,
        @Valid @RequestBody CourseTypeRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(courseTypeService.create(user.getGymId(), request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COURSE_WRITE')")
    public ResponseEntity<CourseTypeResponse> update(
        @AuthenticationPrincipal StaffUserDetails user,
        @PathVariable UUID id,
        @Valid @RequestBody CourseTypeRequest request
    ) {
        return ResponseEntity.ok(courseTypeService.update(id, user.getGymId(), request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COURSE_WRITE')")
    public ResponseEntity<Void> delete(
        @AuthenticationPrincipal StaffUserDetails user,
        @PathVariable UUID id
    ) {
        courseTypeService.delete(id, user.getGymId());
        return ResponseEntity.noContent().build();
    }
}
