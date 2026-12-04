package com.gymflow.app.shared.security;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Locale;
import java.util.Set;

/**
 * Prevents Server-Side Request Forgery (SSRF) when opening outbound sockets
 * to tenant-configured hosts (SMTP servers, hardware readers).
 */
public final class SsrfValidator {

    private static final Set<String> BLOCKED_HOSTNAMES = Set.of(
        "localhost",
        "localhost.localdomain",
        "postgres",
        "gymsaas-postgres",
        "minio",
        "gymsaas-minio",
        "redis",
        "metadata.google.internal"
    );

    private SsrfValidator() {
    }

    /**
     * Validates that a host resolves only to public, routable IP addresses (for cloud SMTP).
     */
    public static void validatePublicHost(String host) {
        String normalized = normalizeHost(host);
        if (BLOCKED_HOSTNAMES.contains(normalized) || normalized.endsWith(".internal") || normalized.endsWith(".local")) {
            throw new IllegalArgumentException("Host non consentito per motivi di sicurezza: " + host);
        }
        try {
            InetAddress[] addresses = InetAddress.getAllByName(normalized);
            if (addresses.length == 0) {
                throw new IllegalArgumentException("Host non risolvibile: " + host);
            }
            for (InetAddress addr : addresses) {
                if (isForbiddenPublicAddress(addr)) {
                    throw new IllegalArgumentException("Indirizzo IP interno o riservato non consentito: " + host);
                }
            }
        } catch (UnknownHostException e) {
            throw new IllegalArgumentException("Host non risolvibile: " + host, e);
        }
    }

    /**
     * Validates hardware reader hosts (blocks loopback, link-local metadata 169.254.0.0/16,
     * wildcard 0.0.0.0, and internal Docker service names).
     */
    public static void validateHardwareHost(String host) {
        String normalized = normalizeHost(host);
        if (BLOCKED_HOSTNAMES.contains(normalized) || "0.0.0.0".equals(normalized) || "::".equals(normalized)) {
            throw new IllegalArgumentException("Host hardware non consentito: " + host);
        }
        try {
            InetAddress[] addresses = InetAddress.getAllByName(normalized);
            for (InetAddress addr : addresses) {
                if (addr.isAnyLocalAddress()
                    || addr.isLoopbackAddress()
                    || addr.isLinkLocalAddress()
                    || addr.isMulticastAddress()) {
                    throw new IllegalArgumentException("Indirizzo hardware non consentito: " + host);
                }
            }
        } catch (UnknownHostException e) {
            throw new IllegalArgumentException("Host hardware non risolvibile: " + host, e);
        }
    }

    private static String normalizeHost(String host) {
        if (host == null || host.isBlank()) {
            throw new IllegalArgumentException("Host mancante");
        }
        return host.trim().toLowerCase(Locale.ROOT);
    }

    private static boolean isForbiddenPublicAddress(InetAddress addr) {
        if (addr.isAnyLocalAddress()
            || addr.isLoopbackAddress()
            || addr.isLinkLocalAddress()
            || addr.isSiteLocalAddress()
            || addr.isMulticastAddress()) {
            return true;
        }
        byte[] bytes = addr.getAddress();
        if (bytes.length == 4) {
            int b0 = bytes[0] & 0xFF;
            int b1 = bytes[1] & 0xFF;
            // CGNAT 100.64.0.0/10
            if (b0 == 100 && (b1 >= 64 && b1 <= 127)) {
                return true;
            }
        }
        return false;
    }
}
