package com.gymflow.app.reports.service;

import com.gymflow.app.access.repository.AccessRepository;
import com.gymflow.app.access.entity.Access;
import com.gymflow.app.payments.repository.VoucherRepository;
import com.gymflow.app.payments.entity.Voucher;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.members.repository.MedicalCertificateRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.members.entity.MedicalCertificate;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.gym.Gym;
import com.lowagie.text.*;
import com.lowagie.text.pdf.*;
import com.gymflow.app.members.entity.*;
import com.gymflow.app.subscriptions.entity.*;
import com.gymflow.app.payments.entity.*;
import com.gymflow.app.access.entity.*;
import com.gymflow.app.bookings.entity.*;
import com.gymflow.app.communications.entity.*;
import com.gymflow.app.core.gym.*;
import com.gymflow.app.core.staff.*;
import com.gymflow.app.shared.entity.*;
import com.gymflow.app.reports.entity.ReportType;
import com.gymflow.app.members.repository.*;
import com.gymflow.app.subscriptions.repository.*;
import com.gymflow.app.payments.repository.*;
import com.gymflow.app.access.repository.*;
import com.gymflow.app.bookings.repository.*;
import com.gymflow.app.core.gym.*;
import com.gymflow.app.core.auth.StaffUserDetails;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ReportService {

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter DATE_TIME = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private static final Color COLOR_PRIMARY = new Color(79, 70, 229);   // GymFlow Indigo
    private static final Color COLOR_DARK = new Color(15, 23, 42);       // Slate 900
    private static final Color COLOR_SLATE = new Color(30, 41, 59);      // Slate 800
    private static final Color COLOR_MUTED = new Color(100, 116, 139);   // Slate 500
    private static final Color COLOR_BORDER = new Color(226, 232, 240);  // Slate 200
    private static final Color COLOR_BG = new Color(248, 250, 252);      // Slate 50
    private static final Color COLOR_SUCCESS = new Color(21, 128, 61);   // Emerald 700
    private static final Color COLOR_DANGER = new Color(185, 28, 28);    // Red 700
    private static final Color COLOR_WARNING = new Color(180, 83, 9);    // Amber 700

    private final GymRepository gymRepository;
    private final GymSettingsService gymSettingsService;
    private final SubscriptionRepository subscriptionRepository;
    private final MedicalCertificateRepository certificateRepository;
    private final UserRepository userRepository;
    private final AccessRepository accessRepository;
    private final VoucherRepository voucherRepository;

    @Transactional(readOnly = true)
    public void generate(ReportType type, LocalDate from, LocalDate to,
                         HttpServletResponse response) throws IOException, DocumentException {
        validatePeriod(type, from, to);
        UUID gymId = currentGymId();
        Gym gym = gymRepository.findById(gymId).orElseThrow();
        ReportExportHelper.GymHeaderInfo headerInfo =
            ReportExportHelper.GymHeaderInfo.from(gym, gymSettingsService.getSettings(gymId));
        ReportData data = loadData(type, gymId, from, to);

        response.setContentType("application/pdf");
        response.setHeader("Content-Disposition", "attachment; filename=\"" + filename(type, from, to, "pdf") + "\"");

        Document document = new Document(PageSize.A4.rotate(), 32, 32, 50, 38);
        PdfWriter writer = PdfWriter.getInstance(document, response.getOutputStream());
        writer.setPageEvent(new Footer(headerInfo.name()));
        document.open();
        addHeader(document, headerInfo, data.title(), data.periodLabel());
        addSummary(document, data.rows().size());
        addTable(document, data.headers(), data.rows());
        document.close();
    }

    @Transactional(readOnly = true)
    public void generateCsv(ReportType type, LocalDate from, LocalDate to,
                            HttpServletResponse response) throws IOException {
        validatePeriod(type, from, to);
        UUID gymId = currentGymId();
        ReportData data = loadData(type, gymId, from, to);
        ReportExportHelper.writeCsv(response, filename(type, from, to, "csv"), data.headers(), data.rows());
    }

    private ReportData loadData(ReportType type, UUID gymId, LocalDate from, LocalDate to) {
        return switch (type) {
            case SUBSCRIPTIONS_EXPIRED -> subscriptionData("ABBONAMENTI SCADUTI", from, to,
                subscriptionRepository.findForExpiryReport(gymId, from, to), true);
            case SUBSCRIPTIONS_STARTED -> subscriptionData("ABBONAMENTI ATTIVATI", from, to,
                subscriptionRepository.findForStartReport(gymId, from, to), false);
            case CERTIFICATES_EXPIRING -> certificateData("SCADENZE CERTIFICATI", from, to,
                certificateRepository.findForExpiryReport(gymId, from, to));
            case CERTIFICATES_VALID -> certificateData("CERTIFICATI VALIDI", null, null,
                certificateRepository.findLatestValidForReport(gymId, LocalDate.now()));
            case CERTIFICATES_MISSING -> missingCertificatesData(
                userRepository.findWithoutValidCertificate(gymId, LocalDate.now()));
            case CLIENTS -> clientsData(userRepository.findByGymIdAndDeletedAtIsNullOrderByLastNameAscFirstNameAsc(gymId));
            case ACCESSES -> accessesData(from, to, accessRepository.findByGymAndTimeRange(
                gymId, from.atStartOfDay(), to.plusDays(1).atStartOfDay().minusNanos(1)));
            case VOUCHERS -> vouchersData(voucherRepository.findForReport(gymId));
        };
    }

    private ReportData vouchersData(List<Voucher> vouchers) {
        List<List<String>> rows = vouchers.stream().map(v -> List.of(
            code(v.getUser()), v.getUser().getFullName(), value(v.getName()), value(v.getCode()),
            euro(v.getCost()), format(v.getStartDate()), format(v.getEndDate())
        )).toList();
        return new ReportData("VOUCHER CLIENTI", "Situazione al " + format(LocalDate.now()),
            List.of("Codice cliente", "Cliente", "Nome voucher", "Codice voucher", "Costo", "Inizio", "Fine"), rows);
    }

    private ReportData subscriptionData(String title, LocalDate from, LocalDate to,
                                        List<Subscription> items, boolean expiryReport) {
        List<List<String>> rows = items.stream().map(s -> List.of(
            code(s.getUser()), s.getUser().getFullName(), s.getSubscriptionType().getName(),
            format(s.getStartDate()), format(s.getEndDate()), euro(s.getPrice())
        )).toList();
        return new ReportData(title, period(from, to),
            List.of("Codice", "Cliente", "Abbonamento", "Inizio", expiryReport ? "Scadenza" : "Fine", "Prezzo"), rows);
    }

    private ReportData certificateData(String title, LocalDate from, LocalDate to,
                                       List<MedicalCertificate> items) {
        List<List<String>> rows = items.stream().map(c -> List.of(
            code(c.getUser()), c.getUser().getFullName(), format(c.getIssuedDate()),
            format(c.getExpiryDate()), certificateStatus(c)
        )).toList();
        return new ReportData(title, from == null ? "Situazione al " + format(LocalDate.now()) : period(from, to),
            List.of("Codice", "Cliente", "Emissione", "Scadenza", "Stato"), rows);
    }

    private ReportData missingCertificatesData(List<User> users) {
        List<List<String>> rows = users.stream().map(u -> List.of(
            code(u), u.getFullName(), value(u.getPhone()), value(u.getEmail()), u.isActive() ? "Attivo" : "Inattivo"
        )).toList();
        return new ReportData("CERTIFICATI MANCANTI O SCADUTI", "Situazione al " + format(LocalDate.now()),
            List.of("Codice", "Cliente", "Telefono", "Email", "Cliente"), rows);
    }

    private ReportData clientsData(List<User> users) {
        List<List<String>> rows = users.stream().map(u -> List.of(
            code(u), u.getFullName(), value(u.getPhone()), value(u.getEmail()),
            format(u.getBirthDate()), u.isActive() ? "Attivo" : "Inattivo"
        )).toList();
        return new ReportData("ELENCO CLIENTI", "Situazione al " + format(LocalDate.now()),
            List.of("Codice", "Cliente", "Telefono", "Email", "Nascita", "Stato"), rows);
    }

    private ReportData accessesData(LocalDate from, LocalDate to, List<Access> accesses) {
        List<List<String>> rows = new ArrayList<>();
        for (Access a : accesses) {
            rows.add(List.of(a.getAccessTime().format(DATE_TIME),
                a.getUser() == null ? "—" : a.getUser().getFullName(),
                value(a.getNfcTagUid()), a.isGranted() ? "Consentito" : "Negato",
                a.getDenialReason() == null ? "—" : a.getDenialReason().name()));
        }
        return new ReportData("REGISTRO ACCESSI", period(from, to),
            List.of("Data e ora", "Cliente", "Tag NFC", "Esito", "Motivo"), rows);
    }

    private void addHeader(Document document, ReportExportHelper.GymHeaderInfo headerInfo, String title, String period) throws DocumentException {
        PdfPTable table = new PdfPTable(new float[]{1.2f, 1f});
        table.setWidthPercentage(100);
        
        PdfPCell left = ReportExportHelper.buildGymHeaderCell(headerInfo);
        table.addCell(left);
        
        PdfPCell right = noBorder();
        Paragraph heading = new Paragraph(title, font(17, Font.BOLD, COLOR_DARK));
        heading.setAlignment(Element.ALIGN_RIGHT);
        right.addElement(heading);
        Paragraph subtitle = new Paragraph(period, font(9, Font.NORMAL, COLOR_MUTED));
        subtitle.setAlignment(Element.ALIGN_RIGHT);
        right.addElement(subtitle);
        table.addCell(right);
        table.setSpacingAfter(8);
        document.add(table);

        // Solid Indigo accent bar
        PdfPTable line = new PdfPTable(1);
        line.setWidthPercentage(100);
        PdfPCell cell = new PdfPCell();
        cell.setBorder(Rectangle.NO_BORDER);
        cell.setBackgroundColor(COLOR_PRIMARY);
        cell.setFixedHeight(2.5f);
        line.addCell(cell);
        line.setSpacingAfter(10);
        document.add(line);
    }

    private void addSummary(Document document, int count) throws DocumentException {
        PdfPTable card = new PdfPTable(1);
        card.setWidthPercentage(100);
        card.setSpacingAfter(12);

        PdfPCell cell = new PdfPCell();
        cell.setBackgroundColor(COLOR_BG);
        cell.setBorderColor(COLOR_BORDER);
        cell.setBorderWidth(1f);
        cell.setPadding(7f);

        Paragraph p = new Paragraph("TOTALE RECORD ESTRATTI: " + count, font(9, Font.BOLD, COLOR_PRIMARY));
        cell.addElement(p);
        card.addCell(cell);
        document.add(card);
    }

    private void addTable(Document document, List<String> headers, List<List<String>> rows) throws DocumentException {
        PdfPTable table = new PdfPTable(headers.size());
        table.setWidthPercentage(100);
        table.setHeaderRows(1);

        for (String header : headers) {
            PdfPCell cell = new PdfPCell(new Phrase(header.toUpperCase(), font(8.5f, Font.BOLD, Color.WHITE)));
            cell.setBackgroundColor(COLOR_SLATE);
            cell.setPadding(6.5f);
            cell.setBorderColor(new Color(51, 65, 85));
            table.addCell(cell);
        }

        if (rows.isEmpty()) {
            PdfPCell empty = new PdfPCell(new Phrase("Nessun risultato disponibile per i filtri selezionati.", font(9.5f, Font.NORMAL, COLOR_MUTED)));
            empty.setColspan(headers.size());
            empty.setPadding(18);
            empty.setHorizontalAlignment(Element.ALIGN_CENTER);
            empty.setBackgroundColor(COLOR_BG);
            empty.setBorderColor(COLOR_BORDER);
            table.addCell(empty);
        } else {
            int index = 0;
            for (List<String> row : rows) {
                Color rowBg = (index % 2 == 1) ? COLOR_BG : Color.WHITE;
                for (String value : row) {
                    Color textColor = COLOR_DARK;
                    int fontStyle = Font.NORMAL;

                    if ("Valido".equalsIgnoreCase(value) || "Consentito".equalsIgnoreCase(value) || "Attivo".equalsIgnoreCase(value)) {
                        textColor = COLOR_SUCCESS;
                        fontStyle = Font.BOLD;
                    } else if ("Scaduto".equalsIgnoreCase(value) || "Negato".equalsIgnoreCase(value) || "Inattivo".equalsIgnoreCase(value)) {
                        textColor = COLOR_DANGER;
                        fontStyle = Font.BOLD;
                    } else if ("In scadenza".equalsIgnoreCase(value)) {
                        textColor = COLOR_WARNING;
                        fontStyle = Font.BOLD;
                    }

                    PdfPCell cell = new PdfPCell(new Phrase(value, font(8.5f, fontStyle, textColor)));
                    cell.setPadding(6f);
                    cell.setBorderColor(COLOR_BORDER);
                    cell.setBackgroundColor(rowBg);
                    table.addCell(cell);
                }
                index++;
            }
        }
        document.add(table);
    }

    private void validatePeriod(ReportType type, LocalDate from, LocalDate to) {
        boolean required = type == ReportType.SUBSCRIPTIONS_EXPIRED
            || type == ReportType.SUBSCRIPTIONS_STARTED
            || type == ReportType.CERTIFICATES_EXPIRING
            || type == ReportType.ACCESSES;
        if (required && (from == null || to == null)) throw new IllegalArgumentException("Il periodo è obbligatorio per questo report");
        if (from != null && to != null && from.isAfter(to)) throw new IllegalArgumentException("La data iniziale non può superare quella finale");
    }

    private UUID currentGymId() {
        StaffUserDetails details = (StaffUserDetails) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return details.getGymId();
    }

    private static Font font(float size, int style, Color color) { return FontFactory.getFont(FontFactory.HELVETICA, size, style, color); }
    private static PdfPCell noBorder() { PdfPCell c = new PdfPCell(); c.setBorder(Rectangle.NO_BORDER); return c; }
    private static String period(LocalDate from, LocalDate to) { return "Periodo: " + format(from) + " - " + format(to); }
    private static String format(LocalDate date) { return date == null ? "—" : date.format(DATE); }
    private static String value(String value) { return value == null || value.isBlank() ? "—" : value; }
    private static String code(User user) { return user.getClientCode() == null ? "—" : String.valueOf(user.getClientCode()); }
    private static String euro(java.math.BigDecimal amount) { return amount == null ? "—" : String.format(java.util.Locale.ITALY, "€ %.2f", amount); }
    private static String certificateStatus(MedicalCertificate c) {
        if (c.getExpiryDate().isBefore(LocalDate.now())) return "Scaduto";
        if (!c.getExpiryDate().isAfter(LocalDate.now().plusDays(30))) return "In scadenza";
        return "Valido";
    }
    private static String filename(ReportType type, LocalDate from, LocalDate to, String ext) {
        String suffix = from != null && to != null ? "_" + from + "_" + to : "_" + LocalDate.now();
        return "report_" + type.name().toLowerCase() + suffix + "." + ext;
    }

    private record ReportData(String title, String periodLabel, List<String> headers, List<List<String>> rows) {}

    private static class Footer extends PdfPageEventHelper {
        private final String gymName;
        Footer(String gymName) { this.gymName = gymName; }
        @Override public void onEndPage(PdfWriter writer, Document document) {
            PdfContentByte cb = writer.getDirectContent();
            cb.setColorStroke(new Color(226, 232, 240));
            cb.setLineWidth(0.5f);
            cb.moveTo(document.left(), document.bottom() - 8);
            cb.lineTo(document.right(), document.bottom() - 8);
            cb.stroke();

            Font footer = font(8, Font.NORMAL, COLOR_MUTED);
            ColumnText.showTextAligned(cb, Element.ALIGN_LEFT,
                new Phrase(gymName + " — Documento Gestionale Ufficiale", footer), document.left(), document.bottom() - 19, 0);
            ColumnText.showTextAligned(cb, Element.ALIGN_RIGHT,
                new Phrase("Pagina " + writer.getPageNumber(), footer), document.right(), document.bottom() - 19, 0);
        }
    }
}
