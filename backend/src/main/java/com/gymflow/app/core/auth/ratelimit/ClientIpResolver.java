package com.gymflow.app.core.auth.ratelimit;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Resolves the client IP from {@link HttpServletRequest#getRemoteAddr()}.
 * Reverse-proxy headers ({@code X-Forwarded-For}) are handled exclusively by Spring/Tomcat
 * when {@code server.forward-headers-strategy=framework} and trusted proxies are configured,
 * preventing client-side header spoofing.
 */
public final class ClientIpResolver {

    private ClientIpResolver() {
    }

    public static String resolveClientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String remoteAddr = request.getRemoteAddr();
        if (remoteAddr == null || remoteAddr.isBlank()) {
            return "unknown";
        }
        return cleanIp(remoteAddr.trim());
    }

    private static String cleanIp(String ip) {
        if ("0:0:0:0:0:0:0:1".equals(ip) || "::1".equals(ip)) {
            return "127.0.0.1";
        }
        return ip;
    }
}
