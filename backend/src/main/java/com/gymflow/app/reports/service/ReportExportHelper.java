package com.gymflow.app.reports.service;

import com.gymflow.app.core.gym.Gym;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfPCell;
import jakarta.servlet.http.HttpServletResponse;

import java.awt.Color;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

/**
 * Shared helper for resolving gym settings into PDF headers and writing UTF-8 CSV exports.
 */
final class ReportExportHelper {

    private static final Color COLOR_PRIMARY = new Color(79, 70, 229);
    private static final Color COLOR_MUTED = new Color(100, 116, 139);

    private ReportExportHelper() {
    }

    record GymHeaderInfo(
        String name,
        String address,
        String fiscalCode,
        String vatNumber,
        String rasdNumber,
        String affiliation,
        String phone,
        String email
    ) {
        static GymHeaderInfo from(Gym gym) {
            Map<String, Object> settings = gym.getSettings() != null ? gym.getSettings() : Map.of();
            return new GymHeaderInfo(
                settingOrDefault(settings, "asdName", gym.getName()),
                settingOrDefault(settings, "asdLegalAddress", gym.getAddress()),
                settingOrDefault(settings, "asdFiscalCode", ""),
                settingOrDefault(settings, "asdVatNumber", ""),
                settingOrDefault(settings, "asdRasdNumber", ""),
                settingOrDefault(settings, "asdAffiliation", ""),
                nonBlankOrEmpty(gym.getPhone()),
                nonBlankOrEmpty(gym.getEmail())
            );
        }
    }

    static PdfPCell buildGymHeaderCell(GymHeaderInfo info) {
        Font gymFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13, COLOR_PRIMARY);
        Font detailFont = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, COLOR_MUTED);

        PdfPCell cell = new PdfPCell();
        cell.setBorder(Rectangle.NO_BORDER);
        cell.addElement(new Paragraph(info.name().toUpperCase(), gymFont));

        if (!info.address().isBlank()) {
            cell.addElement(new Paragraph(info.address(), detailFont));
        }

        StringBuilder fiscalLine = new StringBuilder();
        if (!info.fiscalCode().isBlank()) {
            fiscalLine.append("C.F.: ").append(info.fiscalCode());
        }
        if (!info.vatNumber().isBlank()) {
            if (!fiscalLine.isEmpty()) fiscalLine.append(" | ");
            fiscalLine.append("P.IVA: ").append(info.vatNumber());
        }
        if (!fiscalLine.isEmpty()) {
            cell.addElement(new Paragraph(fiscalLine.toString(), detailFont));
        }

        StringBuilder affiliationLine = new StringBuilder();
        if (!info.rasdNumber().isBlank()) {
            affiliationLine.append("RASD: ").append(info.rasdNumber());
        }
        if (!info.affiliation().isBlank()) {
            if (!affiliationLine.isEmpty()) affiliationLine.append(" | ");
            affiliationLine.append(info.affiliation());
        }
        if (!affiliationLine.isEmpty()) {
            cell.addElement(new Paragraph(affiliationLine.toString(), detailFont));
        }

        if (!info.phone().isBlank() || !info.email().isBlank()) {
            String contact = info.phone()
                + (!info.phone().isBlank() && !info.email().isBlank() ? " | " : "")
                + info.email();
            cell.addElement(new Paragraph(contact, detailFont));
        }

        return cell;
    }

    static void writeCsv(
        HttpServletResponse response,
        String filename,
        List<String> headers,
        List<List<String>> rows
    ) throws IOException {
        response.setContentType("text/csv; charset=UTF-8");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setHeader("Content-Disposition", "attachment; filename=\"" + filename + "\"");

        try (PrintWriter writer = new PrintWriter(new OutputStreamWriter(response.getOutputStream(), StandardCharsets.UTF_8))) {
            // UTF-8 BOM for Excel compatibility with accented characters and Euro sign
            writer.write('\uFEFF');
            writer.println(formatCsvRow(headers));
            for (List<String> row : rows) {
                writer.println(formatCsvRow(row));
            }
            writer.flush();
        }
    }

    static String formatCsvRow(List<String> fields) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < fields.size(); i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(escapeCsvField(fields.get(i)));
        }
        return sb.toString();
    }

    static String escapeCsvField(String raw) {
        if (raw == null) {
            return "";
        }
        String value = sanitizeFormulaInjection(raw);
        boolean needsQuotes = value.indexOf(',') >= 0
            || value.indexOf('"') >= 0
            || value.indexOf('\n') >= 0
            || value.indexOf('\r') >= 0;
        if (!needsQuotes) {
            return value;
        }
        return "\"" + value.replace("\"", "\"\"") + "\"";
    }

    private static String sanitizeFormulaInjection(String value) {
        if (value.isEmpty()) {
            return value;
        }
        char first = value.charAt(0);
        if (first == '=' || first == '+' || first == '@' || first == '\t' || first == '\r') {
            return "'" + value;
        }
        // Prefix '-' only when it is not a negative number (e.g. -10.50)
        if (first == '-' && !value.matches("^-\\d+([.,]\\d+)?$")) {
            return "'" + value;
        }
        return value;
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
