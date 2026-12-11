package com.gymflow.app.bookings.dto;

import com.gymflow.app.core.gym.Gym;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

public record PublicGymInfoResponse(
    UUID id,
    String name,
    String address,
    String phone,
    String email,
    String bookingAccentColor,
    String gdprDpoEmail,
    String gdprTermsText,
    String gdprPrivacyPolicy,
    boolean publicBookingEnabled
) {
    private static final Pattern HEX_COLOR_PATTERN = Pattern.compile("^#[0-9a-fA-F]{6}$");

    public static PublicGymInfoResponse from(Gym g) {
        return from(g, true);
    }

    public static PublicGymInfoResponse from(Gym g, boolean publicBookingEnabled) {
        if (g == null) {
            return new PublicGymInfoResponse(null, "Palestra", null, null, null, null, null, null, null, publicBookingEnabled);
        }
        Map<String, Object> settings = g.getSettings();
        String configuredName = extractNonBlankString(settings, "asdName");
        String configuredAddress = extractNonBlankString(settings, "asdLegalAddress");
        String configuredAccent = extractHexColor(settings, "publicBookingAccentColor");
        String gdprDpoEmail = extractNonBlankString(settings, "gdprDpoEmail");
        String gdprTermsText = extractNonBlankString(settings, "gdprTermsText");
        String gdprPrivacyPolicy = extractNonBlankString(settings, "gdprPrivacyPolicy");
        return new PublicGymInfoResponse(
            g.getId(),
            configuredName != null ? configuredName : g.getName(),
            configuredAddress != null ? configuredAddress : g.getAddress(),
            g.getPhone(),
            g.getEmail(),
            configuredAccent,
            gdprDpoEmail,
            gdprTermsText,
            gdprPrivacyPolicy,
            publicBookingEnabled
        );
    }

    private static String extractHexColor(Map<String, Object> settings, String key) {
        String raw = extractNonBlankString(settings, key);
        if (raw == null) return null;
        return HEX_COLOR_PATTERN.matcher(raw).matches() ? raw : null;
    }

    private static String extractNonBlankString(Map<String, Object> settings, String key) {
        if (settings == null || !settings.containsKey(key)) return null;
        Object val = settings.get(key);
        if (val == null) return null;
        String str = val.toString().trim();
        return str.isEmpty() ? null : str;
    }
}
