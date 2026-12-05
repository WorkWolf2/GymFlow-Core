package com.gymflow.app.core.gym;

import java.util.Map;

/**
 * Resolved gym/ASD branding, contact, and fiscal details for PDF exports.
 * Prefers {@link GymSettingsService} keys and falls back cleanly to {@link Gym} columns.
 */
public record GymHeaderInfo(
    String name,
    String address,
    String fiscalCode,
    String vatNumber,
    String rasdNumber,
    String affiliation,
    String phone,
    String email,
    String receiptTaxNote
) {

    public static GymHeaderInfo from(Gym gym, Map<String, Object> settings) {
        Map<String, Object> effective = settings != null
            ? settings
            : (gym != null && gym.getSettings() != null ? gym.getSettings() : Map.of());
        String gymName = gym != null ? gym.getName() : "";
        String gymAddress = gym != null ? gym.getAddress() : "";
        String gymPhone = gym != null ? gym.getPhone() : "";
        String gymEmail = gym != null ? gym.getEmail() : "";
        return new GymHeaderInfo(
            settingOrDefault(effective, "asdName", gymName),
            settingOrDefault(effective, "asdLegalAddress", gymAddress),
            settingOrDefault(effective, "asdFiscalCode", ""),
            settingOrDefault(effective, "asdVatNumber", ""),
            settingOrDefault(effective, "asdRasdNumber", ""),
            settingOrDefault(effective, "asdAffiliation", ""),
            nonBlankOrEmpty(gymPhone),
            nonBlankOrEmpty(gymEmail),
            settingOrDefault(effective, "receiptTaxNote", "")
        );
    }

    private static String settingOrDefault(Map<String, Object> settings, String key, String defaultValue) {
        if (settings != null && settings.containsKey(key)) {
            Object val = settings.get(key);
            if (val != null && !val.toString().isBlank()) {
                return val.toString().trim();
            }
        }
        return nonBlankOrEmpty(defaultValue);
    }

    private static String nonBlankOrEmpty(String value) {
        return value != null && !value.isBlank() ? value.trim() : "";
    }
}
