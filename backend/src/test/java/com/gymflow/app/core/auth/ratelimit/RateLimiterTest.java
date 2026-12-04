package com.gymflow.app.core.auth.ratelimit;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.io.IOException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RateLimiterTest {

    private RateLimiterProperties properties;
    private RateLimiterService rateLimiterService;
    private RateLimitingFilter rateLimitingFilter;
    private ObjectMapper objectMapper;
    private FilterChain filterChain;

    @BeforeEach
    void setUp() {
        properties = new RateLimiterProperties();
        properties.setEnabled(true);
        properties.setAuth(new RateLimiterProperties.Policy(3, 60)); // 3 requests per 60s
        properties.setReservationWrite(new RateLimiterProperties.Policy(2, 60)); // 2 requests per 60s
        properties.setReservationRead(new RateLimiterProperties.Policy(5, 60));
        properties.setWebBooking(new RateLimiterProperties.Policy(4, 60));

        rateLimiterService = new RateLimiterService(properties);
        objectMapper = new ObjectMapper();
        rateLimitingFilter = new RateLimitingFilter(rateLimiterService, objectMapper);
        filterChain = mock(FilterChain.class);
    }

    @Test
    void testRateLimiterServiceAllowAndExceed() {
        String ip = "192.168.1.50";

        // 3 requests allowed
        for (int i = 0; i < 3; i++) {
            RateLimitResult result = rateLimiterService.tryConsume(RateLimiterService.BucketType.AUTH, ip);
            assertTrue(result.allowed(), "Request " + (i + 1) + " should be allowed");
            assertEquals(3, result.limit());
        }

        // 4th request must be rejected
        RateLimitResult blocked = rateLimiterService.tryConsume(RateLimiterService.BucketType.AUTH, ip);
        assertFalse(blocked.allowed(), "4th request must be rejected");
        assertEquals(0, blocked.remaining());
        assertTrue(blocked.retryAfterSeconds() >= 1, "Retry-After should be at least 1s");
    }

    @Test
    void testIpIsolation() {
        String ipA = "10.0.0.1";
        String ipB = "10.0.0.2";

        // Exhaust IP A
        for (int i = 0; i < 3; i++) {
            rateLimiterService.tryConsume(RateLimiterService.BucketType.AUTH, ipA);
        }
        RateLimitResult blockedA = rateLimiterService.tryConsume(RateLimiterService.BucketType.AUTH, ipA);
        assertFalse(blockedA.allowed(), "IP A should be blocked");

        // IP B should still be allowed
        RateLimitResult allowedB = rateLimiterService.tryConsume(RateLimiterService.BucketType.AUTH, ipB);
        assertTrue(allowedB.allowed(), "IP B should not be affected by IP A");
        assertEquals(2, allowedB.remaining());
    }

    @Test
    void testBucketTypeIsolation() {
        String ip = "172.16.0.10";

        // Exhaust AUTH bucket
        for (int i = 0; i < 3; i++) {
            rateLimiterService.tryConsume(RateLimiterService.BucketType.AUTH, ip);
        }
        assertFalse(rateLimiterService.tryConsume(RateLimiterService.BucketType.AUTH, ip).allowed());

        // RESERVATION_WRITE should still be allowed
        RateLimitResult resWrite = rateLimiterService.tryConsume(RateLimiterService.BucketType.RESERVATION_WRITE, ip);
        assertTrue(resWrite.allowed(), "RESERVATION_WRITE should not be blocked when AUTH is exhausted");
    }

    @Test
    void testFilterBlocksLoginBruteForce() throws ServletException, IOException {
        String clientIp = "198.51.100.1";

        for (int i = 1; i <= 3; i++) {
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/login");
            request.setRemoteAddr(clientIp);
            MockHttpServletResponse response = new MockHttpServletResponse();
            FilterChain chain = mock(FilterChain.class);

            rateLimitingFilter.doFilter(request, response, chain);

            assertEquals(200, response.getStatus());
            assertEquals("3", response.getHeader("X-RateLimit-Limit"));
            verify(chain, times(1)).doFilter(request, response);
        }

        // 4th login attempt must be rejected with 429
        MockHttpServletRequest blockedRequest = new MockHttpServletRequest("POST", "/api/auth/login");
        blockedRequest.setRemoteAddr(clientIp);
        MockHttpServletResponse blockedResponse = new MockHttpServletResponse();
        FilterChain blockedChain = mock(FilterChain.class);

        rateLimitingFilter.doFilter(blockedRequest, blockedResponse, blockedChain);

        assertEquals(429, blockedResponse.getStatus());
        assertNotNull(blockedResponse.getHeader("Retry-After"));
        assertNotNull(blockedResponse.getHeader("X-RateLimit-Retry-After-Seconds"));
        assertTrue(blockedResponse.getContentAsString().contains("Too Many Requests"));
        assertTrue(blockedResponse.getContentAsString().contains("retryAfterSeconds"));
        verify(blockedChain, never()).doFilter(any(), any());
    }

    @Test
    void testFilterBlocksPublicReservationSpam() throws ServletException, IOException {
        String clientIp = "203.0.113.42";

        // Reservation write capacity is 2
        for (int i = 0; i < 2; i++) {
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/public/reservations");
            request.setRemoteAddr(clientIp);
            MockHttpServletResponse response = new MockHttpServletResponse();
            FilterChain chain = mock(FilterChain.class);

            rateLimitingFilter.doFilter(request, response, chain);
            assertEquals(200, response.getStatus());
            verify(chain, times(1)).doFilter(request, response);
        }

        // 3rd attempt: blocked with 429 JSON
        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/public/reservations");
        blockedReq.setRemoteAddr(clientIp);
        MockHttpServletResponse blockedResp = new MockHttpServletResponse();
        FilterChain blockedChain = mock(FilterChain.class);

        rateLimitingFilter.doFilter(blockedReq, blockedResp, blockedChain);

        assertEquals(429, blockedResp.getStatus());
        assertTrue(blockedResp.getContentAsString().contains("Too Many Requests"));
        verify(blockedChain, never()).doFilter(any(), any());
    }

    @Test
    void testFilterBlocksWebBookingHtmlResponse() throws ServletException, IOException {
        String clientIp = "192.0.2.99";

        // Web booking capacity is 4
        for (int i = 0; i < 4; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("GET", "/prenota");
            req.setRemoteAddr(clientIp);
            MockHttpServletResponse resp = new MockHttpServletResponse();
            rateLimitingFilter.doFilter(req, resp, mock(FilterChain.class));
            assertEquals(200, resp.getStatus());
        }

        // 5th attempt: blocked with HTML response
        MockHttpServletRequest blockedReq = new MockHttpServletRequest("GET", "/prenota");
        blockedReq.setRemoteAddr(clientIp);
        MockHttpServletResponse blockedResp = new MockHttpServletResponse();
        FilterChain blockedChain = mock(FilterChain.class);

        rateLimitingFilter.doFilter(blockedReq, blockedResp, blockedChain);

        assertEquals(429, blockedResp.getStatus());
        assertTrue(blockedResp.getContentType().contains("text/html"));
        assertTrue(blockedResp.getContentAsString().contains("Troppe Richieste"));
        verify(blockedChain, never()).doFilter(any(), any());
    }

    @Test
    void testNonProtectedEndpointsBypassRateLimiter() throws ServletException, IOException {
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/clients");
        req.setRemoteAddr("10.0.0.99");
        MockHttpServletResponse resp = new MockHttpServletResponse();

        rateLimitingFilter.doFilter(req, resp, filterChain);

        verify(filterChain, times(1)).doFilter(req, resp);
        assertNull(resp.getHeader("X-RateLimit-Limit"));
    }

    @Test
    void testDisabledRateLimiterAllowsAll() {
        properties.setEnabled(false);

        for (int i = 0; i < 100; i++) {
            RateLimitResult result = rateLimiterService.tryConsume(RateLimiterService.BucketType.AUTH, "1.2.3.4");
            assertTrue(result.allowed());
        }
    }

    @Test
    void testXForwardedForHeaderIsIgnoredByClientIpResolver() throws ServletException, IOException {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
        req.addHeader("X-Forwarded-For", "203.0.113.195, 70.41.3.18, 150.172.238.178");
        req.setRemoteAddr("127.0.0.1");

        String resolvedIp = ClientIpResolver.resolveClientIp(req);
        assertEquals("127.0.0.1", resolvedIp);
    }
}
