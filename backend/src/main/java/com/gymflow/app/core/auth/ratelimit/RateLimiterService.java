package com.gymflow.app.core.auth.ratelimit;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
@Slf4j
public class RateLimiterService {

    private final RateLimiterProperties properties;
    private final ConcurrentHashMap<String, TokenBucket> buckets = new ConcurrentHashMap<>();

    public enum BucketType {
        AUTH,
        RESERVATION_WRITE,
        RESERVATION_READ,
        WEB_BOOKING
    }

    public RateLimitResult tryConsume(BucketType type, String clientIp) {
        if (!properties.isEnabled()) {
            return RateLimitResult.allowed(Long.MAX_VALUE, Long.MAX_VALUE);
        }

        RateLimiterProperties.Policy policy = getPolicyForType(type);
        if (policy == null || policy.getCapacity() <= 0) {
            return RateLimitResult.allowed(Long.MAX_VALUE, Long.MAX_VALUE);
        }

        String key = type.name() + ":" + (clientIp != null ? clientIp : "unknown");
        TokenBucket bucket = buckets.computeIfAbsent(
            key,
            k -> new TokenBucket(policy.getCapacity(), policy.getDurationSeconds())
        );

        return bucket.tryConsume();
    }

    private RateLimiterProperties.Policy getPolicyForType(BucketType type) {
        return switch (type) {
            case AUTH -> properties.getAuth();
            case RESERVATION_WRITE -> properties.getReservationWrite();
            case RESERVATION_READ -> properties.getReservationRead();
            case WEB_BOOKING -> properties.getWebBooking();
        };
    }

    /**
     * Periodic cleanup of buckets inactive for more than 15 minutes to avoid memory leaks.
     */
    @Scheduled(fixedRate = 900_000)
    public void cleanupStaleBuckets() {
        long now = System.currentTimeMillis();
        long maxIdleMs = 15 * 60 * 1000L;
        int initialSize = buckets.size();

        buckets.entrySet().removeIf(entry -> (now - entry.getValue().getLastAccessTimeMs()) > maxIdleMs);

        int removed = initialSize - buckets.size();
        if (removed > 0) {
            log.debug("Cleaned up {} stale rate limiter buckets (remaining: {})", removed, buckets.size());
        }
    }

    public void clearAll() {
        buckets.clear();
    }

    public int getActiveBucketsCount() {
        return buckets.size();
    }

    /**
     * Thread-safe Token Bucket implementation.
     */
    static class TokenBucket {
        private final long capacity;
        private final double refillRatePerSecond;
        private double availableTokens;
        private long lastRefillTimeMs;
        private long lastAccessTimeMs;

        public TokenBucket(long capacity, long durationSeconds) {
            this.capacity = capacity;
            this.refillRatePerSecond = (double) capacity / (double) Math.max(1, durationSeconds);
            this.availableTokens = capacity;
            long now = System.currentTimeMillis();
            this.lastRefillTimeMs = now;
            this.lastAccessTimeMs = now;
        }

        public synchronized RateLimitResult tryConsume() {
            long now = System.currentTimeMillis();
            this.lastAccessTimeMs = now;
            refill(now);

            if (availableTokens >= 1.0) {
                availableTokens -= 1.0;
                long remaining = (long) Math.floor(availableTokens);
                return RateLimitResult.allowed(capacity, remaining);
            } else {
                double missingTokens = 1.0 - availableTokens;
                long retryAfterSeconds = (long) Math.ceil(missingTokens / refillRatePerSecond);
                return RateLimitResult.rejected(capacity, Math.max(1, retryAfterSeconds));
            }
        }

        private void refill(long now) {
            long elapsedMs = now - lastRefillTimeMs;
            if (elapsedMs > 0) {
                double addedTokens = (elapsedMs / 1000.0) * refillRatePerSecond;
                availableTokens = Math.min(capacity, availableTokens + addedTokens);
                lastRefillTimeMs = now;
            }
        }

        public synchronized long getLastAccessTimeMs() {
            return lastAccessTimeMs;
        }
    }
}
