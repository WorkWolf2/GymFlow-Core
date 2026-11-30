package com.gymflow.app.core.auth.ratelimit;

import jakarta.servlet.http.HttpServletRequest;

public final class ClientIpResolver {

    private static final String[] IP_HEADER_CANDIDATES = {
        "X-Forwarded-For",
        "X-Real-IP",
        "Proxy-Client-IP",
        "WL-Proxy-Client-IP",
        "HTTP_X_FORWARDED_FOR",
        "HTTP_X_FORWARDED",
        "HTTP_X_CLUSTER_CLIENT_IP",
        "HTTP_CLIENT_IP",
        "HTTP_FORWARDED_FOR",
        "HTTP_FORWARDED",
        "HTTP_VIA",
        "REMOTE_ADDR"
    };

    private ClientIpResolver() {
    }

    public static String resolveClientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }

        for (String header : IP_HEADER_CANDIDATES) {
            String ipList = request.getHeader(header);
            if (ipList != null && !ipList.isBlank() && !"unknown".equalsIgnoreCase(ipList)) {
                // In case of multiple proxies, the first IP is the original client IP
                String firstIp = ipList.split(",")[0].trim();
                if (!firstIp.isBlank() && !"unknown".equalsIgnoreCase(firstIp)) {
                    return cleanIp(firstIp);
                }
            }
        }

        String remoteAddr = request.getRemoteAddr();
        return remoteAddr != null ? cleanIp(remoteAddr) : "unknown";
    }

    private static String cleanIp(String ip) {
        if ("0:0:0:0:0:0:0:1".equals(ip) || "::1".equals(ip)) {
            return "127.0.0.1";
        }
        return ip;
    }
}
