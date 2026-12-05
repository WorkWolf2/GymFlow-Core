package com.gymflow.app.shared.tenant;

import org.slf4j.MDC;

import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Holds the active tenant ({@code gymId}) and platform-scope flag for the current thread.
 * Always clear via {@link #clear()} in a {@code finally} block (or use {@link #runInTenant}).
 */
public final class TenantContext {

    public static final String MDC_GYM_ID = "gymId";
    public static final String MDC_USER_ID = "userId";

    public record Snapshot(UUID gymId, boolean platformScope) {
    }

    private static final ThreadLocal<Snapshot> CURRENT = new ThreadLocal<>();

    private TenantContext() {
    }

    public static void setGymId(UUID gymId) {
        if (gymId == null) {
            clear();
            return;
        }
        CURRENT.set(new Snapshot(gymId, false));
        MDC.put(MDC_GYM_ID, gymId.toString());
    }

    public static void setPlatformScope() {
        CURRENT.set(new Snapshot(null, true));
        MDC.put(MDC_GYM_ID, "platform");
    }

    public static UUID getGymId() {
        Snapshot snapshot = CURRENT.get();
        return snapshot != null ? snapshot.gymId() : null;
    }

    public static Optional<UUID> getOptionalGymId() {
        return Optional.ofNullable(getGymId());
    }

    public static boolean isPlatformScope() {
        Snapshot snapshot = CURRENT.get();
        return snapshot != null && snapshot.platformScope();
    }

    public static Snapshot capture() {
        return CURRENT.get();
    }

    public static void restore(Snapshot snapshot) {
        if (snapshot == null) {
            CURRENT.remove();
            MDC.remove(MDC_GYM_ID);
            return;
        }
        CURRENT.set(snapshot);
        if (snapshot.platformScope()) {
            MDC.put(MDC_GYM_ID, "platform");
        } else if (snapshot.gymId() != null) {
            MDC.put(MDC_GYM_ID, snapshot.gymId().toString());
        } else {
            MDC.remove(MDC_GYM_ID);
        }
    }

    public static void clear() {
        CURRENT.remove();
        MDC.remove(MDC_GYM_ID);
        MDC.remove(MDC_USER_ID);
    }

    public static void runInTenant(UUID gymId, Runnable action) {
        Snapshot previous = capture();
        try {
            setGymId(gymId);
            action.run();
        } finally {
            restore(previous);
        }
    }

    public static <T> T callInTenant(UUID gymId, Supplier<T> action) {
        Snapshot previous = capture();
        try {
            setGymId(gymId);
            return action.get();
        } finally {
            restore(previous);
        }
    }
}
