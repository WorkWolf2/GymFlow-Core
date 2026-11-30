package com.gymflow.app.core.auth.ratelimit;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "app.ratelimit")
public class RateLimiterProperties {

    private boolean enabled = true;

    private Policy auth = new Policy(5, 60);
    private Policy reservationWrite = new Policy(10, 60);
    private Policy reservationRead = new Policy(60, 60);
    private Policy webBooking = new Policy(30, 60);

    @Getter
    @Setter
    public static class Policy {
        private long capacity;
        private long durationSeconds;

        public Policy() {
            this(10, 60);
        }

        public Policy(long capacity, long durationSeconds) {
            this.capacity = capacity;
            this.durationSeconds = durationSeconds;
        }
    }
}
