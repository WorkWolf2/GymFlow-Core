package com.gymflow.app.core.gym;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Atomic per-tenant counter generator backed by {@code gym_counters}.
 */
@Service
@RequiredArgsConstructor
public class GymCounterService {

    private static final String CLIENT_CODE_KEY = "CLIENT_CODE";

    private final JdbcTemplate jdbcTemplate;

    @Transactional
    public long nextValue(UUID gymId, String counterKey) {
        Long value = jdbcTemplate.queryForObject(
            """
            INSERT INTO gym_counters (gym_id, counter_key, last_value)
            VALUES (?, ?, 1)
            ON CONFLICT (gym_id, counter_key)
            DO UPDATE SET last_value = gym_counters.last_value + 1
            RETURNING last_value
            """,
            Long.class,
            gymId,
            counterKey
        );
        if (value == null) {
            throw new IllegalStateException("Impossibile generare il contatore " + counterKey + " per gym " + gymId);
        }
        return value;
    }

    @Transactional
    public long nextClientCode(UUID gymId) {
        return nextValue(gymId, CLIENT_CODE_KEY);
    }

    @Transactional
    public int nextReceiptNumber(UUID gymId, int year) {
        return Math.toIntExact(nextValue(gymId, "RECEIPT_" + year));
    }
}
