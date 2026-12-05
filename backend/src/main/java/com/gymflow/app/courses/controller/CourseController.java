package com.gymflow.app.courses.controller;

import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.courses.dto.CourseRequest;
import com.gymflow.app.courses.dto.CourseResponse;
import com.gymflow.app.courses.service.CourseService;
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
@RequestMapping("/api/courses")
@RequiredArgsConstructor
public class CourseController {

    private final CourseService courseService;

    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COURSE_READ')")
    public ResponseEntity<List<CourseResponse>> list(
        @AuthenticationPrincipal StaffUserDetails user,
        @RequestParam(required = false, defaultValue = "false") boolean activeOnly,
        @RequestParam(required = false) UUID courseTypeId
    ) {
        return ResponseEntity.ok(courseService.list(user.getGymId(), activeOnly, courseTypeId));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COURSE_READ')")
    public ResponseEntity<CourseResponse> getById(
        @AuthenticationPrincipal StaffUserDetails user,
        @PathVariable UUID id
    ) {
        return ResponseEntity.ok(courseService.getById(id, user.getGymId()));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COURSE_WRITE')")
    public ResponseEntity<CourseResponse> create(
        @AuthenticationPrincipal StaffUserDetails user,
        @Valid @RequestBody CourseRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(courseService.create(user.getGymId(), request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COURSE_WRITE')")
    public ResponseEntity<CourseResponse> update(
        @AuthenticationPrincipal StaffUserDetails user,
        @PathVariable UUID id,
        @Valid @RequestBody CourseRequest request
    ) {
        return ResponseEntity.ok(courseService.update(id, user.getGymId(), request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COURSE_WRITE')")
    public ResponseEntity<Void> delete(
        @AuthenticationPrincipal StaffUserDetails user,
        @PathVariable UUID id
    ) {
        courseService.delete(id, user.getGymId());
        return ResponseEntity.noContent().build();
    }
}
