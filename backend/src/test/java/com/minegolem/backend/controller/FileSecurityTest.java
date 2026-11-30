package com.minegolem.backend.controller;

import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.StaffUser;
import com.minegolem.backend.domain.entity.User;
import com.minegolem.backend.repository.UserRepository;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.minegolem.backend.service.FileStorageService;
import io.minio.MinioClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FileSecurityTest {

    private FileStorageService fileStorageService;
    private UserRepository userRepository;
    private FileController fileController;

    private UUID gymId1;
    private UUID gymId2;
    private UUID userIdGym1;
    private UUID userIdGym2;

    private StaffUserDetails staffGym1;
    private StaffUserDetails staffGym2;

    @BeforeEach
    void setUp() {
        MinioClient minioClient = mock(MinioClient.class);
        fileStorageService = new FileStorageService(minioClient);
        ReflectionTestUtils.setField(fileStorageService, "hmacSecret", "test-secret-key-for-unit-testing-32-bytes!");

        userRepository = mock(UserRepository.class);
        fileController = new FileController(fileStorageService, userRepository);

        gymId1 = UUID.randomUUID();
        gymId2 = UUID.randomUUID();
        userIdGym1 = UUID.randomUUID();
        userIdGym2 = UUID.randomUUID();

        Gym gym1 = new Gym();
        gym1.setId(gymId1);
        gym1.setName("Palestra Alpha");

        Gym gym2 = new Gym();
        gym2.setId(gymId2);
        gym2.setName("Palestra Beta");

        User user1 = new User();
        user1.setId(userIdGym1);
        user1.setGym(gym1);

        User user2 = new User();
        user2.setId(userIdGym2);
        user2.setGym(gym2);

        when(userRepository.findById(userIdGym1)).thenReturn(Optional.of(user1));
        when(userRepository.findById(userIdGym2)).thenReturn(Optional.of(user2));

        Role role = new Role();
        role.setName("STAFF");
        role.setPermissions(Set.of());

        StaffUser staffUser1 = new StaffUser();
        staffUser1.setId(UUID.randomUUID());
        staffUser1.setGym(gym1);
        staffUser1.setEmail("staff1@alpha.com");
        staffUser1.setPasswordHash("hash");
        staffUser1.setRole(role);
        staffUser1.setActive(true);
        staffGym1 = new StaffUserDetails(staffUser1);

        StaffUser staffUser2 = new StaffUser();
        staffUser2.setId(UUID.randomUUID());
        staffUser2.setGym(gym2);
        staffUser2.setEmail("staff2@beta.com");
        staffUser2.setPasswordHash("hash");
        staffUser2.setRole(role);
        staffUser2.setActive(true);
        staffGym2 = new StaffUserDetails(staffUser2);
    }

    @Test
    void testDownloadWithValidPresignedUrl() {
        String path = "documents/" + userIdGym1 + "/front.jpg";
        String presignedUrl = fileStorageService.getPresignedUrl(path, Duration.ofMinutes(15));
        assertNotNull(presignedUrl);

        // Parse query params
        long expires = extractParamAsLong(presignedUrl, "expires");
        String sig = extractParam(presignedUrl, "sig");

        // Mock file get
        FileStorageService spyService = spy(fileStorageService);
        doReturn(new ByteArrayInputStream("fake-image".getBytes(StandardCharsets.UTF_8)))
            .when(spyService).get(path);

        FileController controller = new FileController(spyService, userRepository);

        // Anonymous user calling with valid presigned signature -> OK
        ResponseEntity<?> response = controller.download(path, expires, sig, null);
        assertEquals(HttpStatus.OK, response.getStatusCode());
    }

    @Test
    void testDownloadWithTamperedSignatureFails() {
        String path = "documents/" + userIdGym1 + "/front.jpg";
        String presignedUrl = fileStorageService.getPresignedUrl(path, Duration.ofMinutes(15));
        long expires = extractParamAsLong(presignedUrl, "expires");

        // Tampered signature
        String tamperedSig = "invalid-signature-123";

        ResponseEntity<?> response = fileController.download(path, expires, tamperedSig, null);
        assertEquals(HttpStatus.FORBIDDEN, response.getStatusCode());
    }

    @Test
    void testDownloadWithExpiredSignatureFails() {
        String path = "documents/" + userIdGym1 + "/front.jpg";
        // Create an expired presigned URL (-1 minute)
        String expiredUrl = fileStorageService.getPresignedUrl(path, Duration.ofMinutes(-1));
        long expires = extractParamAsLong(expiredUrl, "expires");
        String sig = extractParam(expiredUrl, "sig");

        ResponseEntity<?> response = fileController.download(path, expires, sig, null);
        assertEquals(HttpStatus.FORBIDDEN, response.getStatusCode());
    }

    @Test
    void testDownloadWithoutSignatureAndUnauthenticatedFails() {
        String path = "documents/" + userIdGym1 + "/front.jpg";

        ResponseEntity<?> response = fileController.download(path, null, null, null);
        assertEquals(HttpStatus.UNAUTHORIZED, response.getStatusCode());
    }

    @Test
    void testDownloadWithoutSignatureSameTenantAuthorized() {
        String path = "documents/" + userIdGym1 + "/front.jpg";

        FileStorageService spyService = spy(fileStorageService);
        doReturn(new ByteArrayInputStream("file-content".getBytes(StandardCharsets.UTF_8)))
            .when(spyService).get(path);

        FileController controller = new FileController(spyService, userRepository);

        Authentication auth = new UsernamePasswordAuthenticationToken(staffGym1, null, staffGym1.getAuthorities());
        ResponseEntity<?> response = controller.download(path, null, null, auth);

        assertEquals(HttpStatus.OK, response.getStatusCode());
    }

    @Test
    void testDownloadWithoutSignatureCrossTenantBlocked() {
        // Staff of Gym 2 tries to download document of User of Gym 1
        String path = "documents/" + userIdGym1 + "/front.jpg";

        Authentication auth = new UsernamePasswordAuthenticationToken(staffGym2, null, staffGym2.getAuthorities());
        ResponseEntity<?> response = fileController.download(path, null, null, auth);

        assertEquals(HttpStatus.FORBIDDEN, response.getStatusCode());
    }

    @Test
    void testDownloadReceiptSameTenantAndCrossTenant() {
        String receiptGym1 = "receipts/" + gymId1 + "/2026/ricevuta_1.pdf";

        FileStorageService spyService = spy(fileStorageService);
        doReturn(new ByteArrayInputStream("receipt-pdf".getBytes(StandardCharsets.UTF_8)))
            .when(spyService).get(receiptGym1);

        FileController controller = new FileController(spyService, userRepository);

        // Same gym staff -> OK
        Authentication authGym1 = new UsernamePasswordAuthenticationToken(staffGym1, null, staffGym1.getAuthorities());
        ResponseEntity<?> okResponse = controller.download(receiptGym1, null, null, authGym1);
        assertEquals(HttpStatus.OK, okResponse.getStatusCode());

        // Other gym staff -> FORBIDDEN
        Authentication authGym2 = new UsernamePasswordAuthenticationToken(staffGym2, null, staffGym2.getAuthorities());
        ResponseEntity<?> forbiddenResponse = controller.download(receiptGym1, null, null, authGym2);
        assertEquals(HttpStatus.FORBIDDEN, forbiddenResponse.getStatusCode());
    }

    @Test
    void testPathTraversalRejected() {
        String maliciousPath = "../../etc/passwd";
        ResponseEntity<?> response = fileController.download(maliciousPath, null, null, null);
        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());

        String localTraversal = "local:../uploads/secret.txt";
        ResponseEntity<?> response2 = fileController.download(localTraversal, null, null, null);
        assertEquals(HttpStatus.BAD_REQUEST, response2.getStatusCode());
    }

    private String extractParam(String url, String param) {
        String prefix = param + "=";
        int idx = url.indexOf(prefix);
        if (idx == -1) return null;
        int start = idx + prefix.length();
        int end = url.indexOf('&', start);
        return end == -1 ? url.substring(start) : url.substring(start, end);
    }

    private long extractParamAsLong(String url, String param) {
        String val = extractParam(url, param);
        return val != null ? Long.parseLong(val) : 0L;
    }
}
