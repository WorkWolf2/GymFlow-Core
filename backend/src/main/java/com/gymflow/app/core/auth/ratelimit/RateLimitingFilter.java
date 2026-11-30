package com.gymflow.app.core.auth.ratelimit;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
public class RateLimitingFilter extends OncePerRequestFilter {

    private final RateLimiterService rateLimiterService;
    private final ObjectMapper objectMapper;

    @Override
    protected void doFilterInternal(
        @NonNull HttpServletRequest request,
        @NonNull HttpServletResponse response,
        @NonNull FilterChain filterChain
    ) throws ServletException, IOException {

        RateLimiterService.BucketType bucketType = resolveBucketType(request);
        if (bucketType == null) {
            filterChain.doFilter(request, response);
            return;
        }

        String clientIp = ClientIpResolver.resolveClientIp(request);
        RateLimitResult result = rateLimiterService.tryConsume(bucketType, clientIp);

        // Always add rate-limit information headers
        response.setHeader("X-RateLimit-Limit", String.valueOf(result.limit()));
        response.setHeader("X-RateLimit-Remaining", String.valueOf(Math.max(0, result.remaining())));

        if (result.allowed()) {
            filterChain.doFilter(request, response);
            return;
        }

        // Rate limit exceeded: return HTTP 429
        long retryAfter = result.retryAfterSeconds();
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setHeader("Retry-After", String.valueOf(retryAfter));
        response.setHeader("X-RateLimit-Retry-After-Seconds", String.valueOf(retryAfter));

        log.warn("Rate limit exceeded for IP '{}' on URI '{}' [{}] - retry after {}s",
            clientIp, request.getRequestURI(), bucketType, retryAfter);

        boolean isApi = request.getRequestURI().startsWith("/api/") ||
            (request.getHeader("Accept") != null && request.getHeader("Accept").contains(MediaType.APPLICATION_JSON_VALUE));

        if (isApi) {
            writeJsonResponse(response, retryAfter);
        } else {
            writeHtmlResponse(response, retryAfter);
        }
    }

    private RateLimiterService.BucketType resolveBucketType(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String method = request.getMethod();

        // 1. Login brute force protection
        if ("POST".equalsIgnoreCase(method) && uri.equals("/api/auth/login")) {
            return RateLimiterService.BucketType.AUTH;
        }

        // 2. Public reservation write protection (spam submissions)
        if ("POST".equalsIgnoreCase(method) && uri.equals("/api/public/reservations")) {
            return RateLimiterService.BucketType.RESERVATION_WRITE;
        }

        // 3. Public reservation read protection (slot availability scraping / DoS)
        if ("GET".equalsIgnoreCase(method) && uri.startsWith("/api/public/reservations")) {
            return RateLimiterService.BucketType.RESERVATION_READ;
        }

        // 4. Web booking page protection (/prenota, /booking, /public/reservations)
        if ("GET".equalsIgnoreCase(method) && (
            uri.equals("/prenota") || uri.startsWith("/prenota/") ||
            uri.equals("/booking") || uri.startsWith("/booking/") ||
            uri.equals("/public/reservations")
        )) {
            return RateLimiterService.BucketType.WEB_BOOKING;
        }

        return null;
    }

    private void writeJsonResponse(HttpServletResponse response, long retryAfterSeconds) throws IOException {
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");

        Map<String, Object> errorBody = Map.of(
            "timestamp", Instant.now().toString(),
            "status", HttpStatus.TOO_MANY_REQUESTS.value(),
            "error", "Too Many Requests",
            "message", "Troppi tentativi da questo indirizzo IP. Riprova tra " + retryAfterSeconds + " secondi.",
            "retryAfterSeconds", retryAfterSeconds
        );

        response.getWriter().write(objectMapper.writeValueAsString(errorBody));
    }

    private void writeHtmlResponse(HttpServletResponse response, long retryAfterSeconds) throws IOException {
        response.setContentType(MediaType.TEXT_HTML_VALUE);
        response.setCharacterEncoding("UTF-8");

        String html = """
            <!DOCTYPE html>
            <html lang="it">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Troppe Richieste - GymFlow</title>
                <style>
                    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
                    .card { background: #1e293b; padding: 2.5rem; border-radius: 1rem; border: 1px solid #334155; max-width: 480px; text-align: center; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5); }
                    .icon { font-size: 3rem; margin-bottom: 1rem; }
                    h1 { font-size: 1.5rem; margin: 0 0 0.75rem 0; color: #f87171; }
                    p { color: #94a3b8; font-size: 0.95rem; line-height: 1.5; margin: 0 0 1.5rem 0; }
                    .badge { background: #334155; color: #38bdf8; padding: 0.5rem 1rem; border-radius: 0.5rem; font-weight: 600; font-size: 0.9rem; display: inline-block; }
                </style>
            </head>
            <body>
                <div class="card">
                    <div class="icon">⏳</div>
                    <h1>Troppe Richieste</h1>
                    <p>Hai effettuato troppe richieste in un breve intervallo di tempo per motivi di sicurezza.</p>
                    <div class="badge">Riprova tra %d secondi</div>
                </div>
            </body>
            </html>
            """.formatted(retryAfterSeconds);

        response.getWriter().write(html);
    }
}
