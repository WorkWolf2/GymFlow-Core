package com.gymflow.app.members.service;

import com.gymflow.app.access.repository.NfcTagRepository;
import com.gymflow.app.access.entity.NfcTag;
import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.payments.entity.Voucher;
import com.gymflow.app.payments.entity.Payment;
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
import com.gymflow.app.payments.entity.PaymentType;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import com.gymflow.app.members.repository.*;
import com.gymflow.app.subscriptions.repository.*;
import com.gymflow.app.payments.repository.*;
import com.gymflow.app.access.repository.*;
import com.gymflow.app.bookings.repository.*;
import com.gymflow.app.communications.repository.*;
import com.gymflow.app.core.gym.*;
import com.gymflow.app.core.staff.*;
import com.gymflow.app.core.audit.*;
import com.gymflow.app.core.auth.StaffUserDetails;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.IOException;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ClientSheetPdfService {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final int MAX_PAYMENTS_IN_PDF = 15;

    private final UserRepository userRepository;
    private final GymRepository gymRepository;
    private final GymSettingsService gymSettingsService;
    private final SubscriptionRepository subscriptionRepository;
    private final PaymentRepository paymentRepository;
    private final MedicalCertificateRepository medicalCertificateRepository;
    private final NfcTagRepository nfcTagRepository;

    @Transactional(readOnly = true)
    public void generatePdf(UUID userId, HttpServletResponse response) throws IOException, DocumentException {
        UUID gymId = currentGymId();
        User user = userRepository.findByIdAndGymIdAndDeletedAtIsNull(userId, gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("User", userId));
        Gym gym = gymRepository.findById(gymId).orElseThrow();
        GymHeaderInfo headerInfo = GymHeaderInfo.from(gym, gymSettingsService.getSettings(gymId));

        List<Subscription> subscriptions = subscriptionRepository
            .findByUserIdAndDeletedAtIsNullOrderByStartDateDesc(userId);
        List<Payment> payments = paymentRepository
            .findByUserIdAndDeletedAtIsNullOrderByPaymentDateDesc(userId);
        if (payments.size() > MAX_PAYMENTS_IN_PDF) {
            payments = payments.subList(0, MAX_PAYMENTS_IN_PDF);
        }

        var certOpt = medicalCertificateRepository
            .findFirstByUser_IdAndDeletedAtIsNullOrderByExpiryDateDesc(userId);
        String nfcUid = nfcTagRepository.findByUserIdAndActiveTrue(userId)
            .map(NfcTag::getTagUid)
            .orElse(null);

        String filename = buildFilename(user);
        response.setContentType("application/pdf");
        response.setHeader("Content-Disposition", "attachment; filename=\"" + filename + "\"");

        Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18, new Color(15, 23, 42));
        Font subtitleFont = FontFactory.getFont(FontFactory.HELVETICA, 9.5f, new Color(100, 116, 139));
        Font gymFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13, new Color(79, 70, 229));
        Font sectionFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11, new Color(15, 23, 42));
        Font labelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, new Color(100, 116, 139));
        Font valueFont = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, new Color(15, 23, 42));
        Font headerFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, Color.WHITE);
        Font cellFont = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, new Color(30, 41, 59));

        Document document = new Document(PageSize.A4, 36, 36, 54, 36);
        PdfWriter writer = PdfWriter.getInstance(document, response.getOutputStream());
        writer.setPageEvent(new SheetFooter(headerInfo.name()));
        document.open();

        PdfPTable headerTable = new PdfPTable(2);
        headerTable.setWidthPercentage(100);
        headerTable.setWidths(new float[]{1.2f, 0.8f});
        headerTable.setSpacingAfter(8f);

        PdfPCell gymCell = new PdfPCell();
        gymCell.setBorder(PdfPCell.NO_BORDER);
        gymCell.addElement(new Paragraph(headerInfo.name().toUpperCase(), gymFont));
        if (!headerInfo.address().isBlank()) {
            gymCell.addElement(new Paragraph(headerInfo.address(), subtitleFont));
        }
        StringBuilder fiscalLine = new StringBuilder();
        if (!headerInfo.fiscalCode().isBlank()) {
            fiscalLine.append("C.F.: ").append(headerInfo.fiscalCode());
        }
        if (!headerInfo.vatNumber().isBlank()) {
            if (!fiscalLine.isEmpty()) fiscalLine.append(" | ");
            fiscalLine.append("P.IVA: ").append(headerInfo.vatNumber());
        }
        if (!fiscalLine.isEmpty()) {
            gymCell.addElement(new Paragraph(fiscalLine.toString(), subtitleFont));
        }
        StringBuilder affiliationLine = new StringBuilder();
        if (!headerInfo.rasdNumber().isBlank()) {
            affiliationLine.append("RASD: ").append(headerInfo.rasdNumber());
        }
        if (!headerInfo.affiliation().isBlank()) {
            if (!affiliationLine.isEmpty()) affiliationLine.append(" | ");
            affiliationLine.append(headerInfo.affiliation());
        }
        if (!affiliationLine.isEmpty()) {
            gymCell.addElement(new Paragraph(affiliationLine.toString(), subtitleFont));
        }
        if (!headerInfo.phone().isBlank() || !headerInfo.email().isBlank()) {
            String contact = headerInfo.phone()
                + (!headerInfo.phone().isBlank() && !headerInfo.email().isBlank() ? " | " : "")
                + headerInfo.email();
            gymCell.addElement(new Paragraph(contact, subtitleFont));
        }
        headerTable.addCell(gymCell);

        PdfPCell titleCell = new PdfPCell();
        titleCell.setBorder(PdfPCell.NO_BORDER);
        Paragraph titleP = new Paragraph("SCHEDA CLIENTE", titleFont);
        titleP.setAlignment(Element.ALIGN_RIGHT);
        titleCell.addElement(titleP);
        Paragraph dateP = new Paragraph(
            "Generato il " + LocalDate.now().format(DATE_FMT),
            subtitleFont
        );
        dateP.setAlignment(Element.ALIGN_RIGHT);
        titleCell.addElement(dateP);
        headerTable.addCell(titleCell);
        document.add(headerTable);

        addAccentLine(document);

        // Client Header Badge Card
        PdfPTable clientBadgeTable = new PdfPTable(1);
        clientBadgeTable.setWidthPercentage(100);
        clientBadgeTable.setSpacingAfter(12f);
        PdfPCell badgeCell = new PdfPCell();
        badgeCell.setBackgroundColor(new Color(248, 250, 252));
        badgeCell.setBorderColor(new Color(226, 232, 240));
        badgeCell.setBorderWidth(1f);
        badgeCell.setPadding(10f);
        badgeCell.addElement(new Paragraph(user.getFullName(), FontFactory.getFont(FontFactory.HELVETICA_BOLD, 15, new Color(15, 23, 42))));
        Paragraph pCode = new Paragraph("Codice Univoco: #" + user.getClientCode(), FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, new Color(79, 70, 229)));
        pCode.setSpacingBefore(2f);
        badgeCell.addElement(pCode);
        clientBadgeTable.addCell(badgeCell);
        document.add(clientBadgeTable);

        document.add(new Paragraph("ANAGRAFICA CLIENTE", sectionFont));
        document.add(spacer(4f));
        document.add(fieldTable(labelFont, valueFont,
            row("Codice cliente", "#" + user.getClientCode()),
            row("Nome", user.getFirstName()),
            row("Cognome", user.getLastName()),
            row("Codice fiscale", user.getFiscalCode()),
            row("Data di nascita", formatDate(user.getBirthDate())),
            row("Luogo di nascita", formatBirthPlace(user)),
            row("Sesso", formatSex(user.getSex())),
            row("Email", user.getEmail()),
            row("Telefono", user.getPhone()),
            row("Indirizzo", user.getAddress())
        ));
        document.add(spacer(8f));

        document.add(new Paragraph("CERTIFICATO MEDICO & DISPOSITIVO ACCESSO", sectionFont));
        document.add(spacer(4f));
        MedicalCertificate cert = certOpt.orElse(null);
        document.add(fieldTable(labelFont, valueFont,
            row("Stato Certificato", certStatusLabel(cert)),
            row("Data Emissione", cert != null ? formatDate(cert.getIssuedDate()) : "—"),
            row("Data Scadenza", cert != null ? formatDate(cert.getExpiryDate()) : "—"),
            row("Tag NFC Tornello", nfcUid != null ? nfcUid : "Non assegnato")
        ));
        document.add(spacer(8f));

        if (user.getNotes() != null && !user.getNotes().isBlank()) {
            document.add(new Paragraph("NOTE OPERATIVE", sectionFont));
            document.add(spacer(4f));
            PdfPTable notesTable = new PdfPTable(1);
            notesTable.setWidthPercentage(100);
            notesTable.setSpacingAfter(8f);
            PdfPCell nCell = new PdfPCell(new Phrase(user.getNotes().trim(), valueFont));
            nCell.setBackgroundColor(new Color(248, 250, 252));
            nCell.setBorderColor(new Color(226, 232, 240));
            nCell.setPadding(8f);
            notesTable.addCell(nCell);
            document.add(notesTable);
        }

        document.add(new Paragraph("STORICO ABBONAMENTI", sectionFont));
        document.add(spacer(4f));
        if (subscriptions.isEmpty()) {
            document.add(new Paragraph("Nessun abbonamento registrato.", subtitleFont));
        } else {
            document.add(subscriptionsTable(subscriptions, headerFont, cellFont));
        }
        document.add(spacer(8f));

        document.add(new Paragraph("ULTIMI MOVIMENTI CASSA", sectionFont));
        if (payments.size() == MAX_PAYMENTS_IN_PDF) {
            document.add(new Paragraph(
                "(mostrati gli ultimi " + MAX_PAYMENTS_IN_PDF + " movimenti registrati)",
                subtitleFont
            ));
        }
        document.add(spacer(4f));
        if (payments.isEmpty()) {
            document.add(new Paragraph("Nessun pagamento registrato.", subtitleFont));
        } else {
            document.add(paymentsTable(payments, headerFont, cellFont));
        }

        document.close();
    }

    private PdfPTable subscriptionsTable(List<Subscription> subscriptions, Font headerFont, Font cellFont)
        throws DocumentException {
        PdfPTable table = new PdfPTable(5);
        table.setWidthPercentage(100);
        table.setWidths(new float[]{2.2f, 1.2f, 1.2f, 1f, 1f});
        table.setSpacingBefore(2f);

        Color headerBg = new Color(30, 41, 59); // Slate 800
        addHeaderCell(table, "PIANO", headerFont, headerBg);
        addHeaderCell(table, "INIZIO", headerFont, headerBg);
        addHeaderCell(table, "SCADENZA", headerFont, headerBg);
        addHeaderCell(table, "PREZZO", headerFont, headerBg);
        addHeaderCell(table, "STATO", headerFont, headerBg);

        boolean alt = false;
        for (Subscription sub : subscriptions) {
            Color rowBg = alt ? new Color(248, 250, 252) : Color.WHITE;
            alt = !alt;
            String status = sub.isActive() ? "Attivo"
                : sub.isExpired() ? "Scaduto"
                : "Programmato";
            Color statusColor = sub.isActive() ? new Color(21, 128, 61) : sub.isExpired() ? new Color(185, 28, 28) : new Color(100, 116, 139);
            Font statusFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, statusColor);

            addCellWithBg(table, sub.getSubscriptionType().getName(), cellFont, rowBg);
            addCellWithBg(table, formatDate(sub.getStartDate()), cellFont, rowBg);
            addCellWithBg(table, formatDate(sub.getEndDate()), cellFont, rowBg);
            addCellWithBg(table, formatMoney(sub.getPrice()), cellFont, rowBg);
            addCellWithBg(table, status, statusFont, rowBg);
        }
        return table;
    }

    private PdfPTable paymentsTable(List<Payment> payments, Font headerFont, Font cellFont)
        throws DocumentException {
        PdfPTable table = new PdfPTable(4);
        table.setWidthPercentage(100);
        table.setWidths(new float[]{1.2f, 1.2f, 1.4f, 2.2f});
        table.setSpacingBefore(2f);

        Color headerBg = new Color(30, 41, 59); // Slate 800
        addHeaderCell(table, "DATA", headerFont, headerBg);
        addHeaderCell(table, "IMPORTO", headerFont, headerBg);
        addHeaderCell(table, "METODO", headerFont, headerBg);
        addHeaderCell(table, "NOTE", headerFont, headerBg);

        NumberFormat currency = NumberFormat.getCurrencyInstance(Locale.ITALY);
        boolean alt = false;
        for (Payment payment : payments) {
            Color rowBg = alt ? new Color(248, 250, 252) : Color.WHITE;
            alt = !alt;
            boolean expense = payment.getType() == PaymentType.EXPENSE;
            String amount = (expense ? "− " : "") + currency.format(payment.getAmount().abs());
            Color amountColor = expense ? new Color(185, 28, 28) : new Color(21, 128, 61);
            Font amtFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, amountColor);

            addCellWithBg(table, formatDate(payment.getPaymentDate()), cellFont, rowBg);
            addCellWithBg(table, amount, amtFont, rowBg);
            addCellWithBg(table, formatPaymentMethod(payment.getMethod()), cellFont, rowBg);
            addCellWithBg(table, dash(payment.getNotes()), cellFont, rowBg);
        }
        return table;
    }

    private PdfPTable fieldTable(Font labelFont, Font valueFont, String[]... rows) throws DocumentException {
        PdfPTable table = new PdfPTable(2);
        table.setWidthPercentage(100);
        table.setWidths(new float[]{1f, 2.2f});
        table.setSpacingAfter(2f);
        boolean alt = false;
        for (String[] row : rows) {
            Color rowBg = alt ? new Color(248, 250, 252) : Color.WHITE;
            alt = !alt;
            PdfPCell labelCell = new PdfPCell(new Phrase(row[0], labelFont));
            labelCell.setBackgroundColor(rowBg);
            labelCell.setBorderColor(new Color(226, 232, 240));
            labelCell.setPadding(5f);
            table.addCell(labelCell);

            PdfPCell valueCell = new PdfPCell(new Phrase(dash(row[1]), valueFont));
            valueCell.setBackgroundColor(rowBg);
            valueCell.setBorderColor(new Color(226, 232, 240));
            valueCell.setPadding(5f);
            table.addCell(valueCell);
        }
        return table;
    }

    private static String[] row(String label, String value) {
        return new String[]{label, value};
    }

    private static void addAccentLine(Document document) throws DocumentException {
        PdfPTable lineTable = new PdfPTable(1);
        lineTable.setWidthPercentage(100);
        lineTable.setSpacingAfter(12f);
        PdfPCell lineCell = new PdfPCell();
        lineCell.setBackgroundColor(new Color(79, 70, 229));
        lineCell.setFixedHeight(2.5f);
        lineCell.setBorder(PdfPCell.NO_BORDER);
        lineTable.addCell(lineCell);
        document.add(lineTable);
    }

    private static Paragraph spacer(float after) {
        Paragraph p = new Paragraph(" ");
        p.setSpacingAfter(after);
        return p;
    }

    private static void addHeaderCell(PdfPTable table, String text, Font font, Color bg) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setBackgroundColor(bg);
        cell.setPadding(6.5f);
        cell.setBorderColor(new Color(51, 65, 85));
        table.addCell(cell);
    }

    private static void addCell(PdfPTable table, String text, Font font) {
        addCellWithBg(table, text, font, Color.WHITE);
    }

    private static void addCellWithBg(PdfPTable table, String text, Font font, Color bg) {
        PdfPCell cell = new PdfPCell(new Phrase(text != null ? text : "—", font));
        cell.setBackgroundColor(bg);
        cell.setPadding(6f);
        cell.setBorderColor(new Color(226, 232, 240));
        table.addCell(cell);
    }

    private static String formatDate(LocalDate date) {
        return date != null ? date.format(DATE_FMT) : null;
    }

    private static String formatBirthPlace(User user) {
        if (user.getBirthPlace() == null || user.getBirthPlace().isBlank()) {
            return null;
        }
        if (user.getBirthProvince() != null && !user.getBirthProvince().isBlank()) {
            return user.getBirthPlace() + " (" + user.getBirthProvince() + ")";
        }
        return user.getBirthPlace();
    }

    private static String formatSex(String sex) {
        if (sex == null || sex.isBlank()) {
            return null;
        }
        return switch (sex.toUpperCase(Locale.ROOT)) {
            case "M" -> "Maschile";
            case "F" -> "Femminile";
            default -> sex;
        };
    }

    private static String certStatusLabel(MedicalCertificate cert) {
        if (cert == null) {
            return "Assente";
        }
        return switch (cert.getStatus()) {
            case VALID -> "Valido";
            case EXPIRING_SOON -> "In scadenza";
            case EXPIRED -> "Scaduto";
            case MISSING -> "Assente";
        };
    }

    private static String formatMoney(BigDecimal amount) {
        if (amount == null) {
            return "—";
        }
        return NumberFormat.getCurrencyInstance(Locale.ITALY).format(amount);
    }

    private static String formatPaymentMethod(com.gymflow.app.payments.entity.PaymentMethod method) {
        if (method == null) {
            return "—";
        }
        return switch (method) {
            case CASH -> "Contanti";
            case CARD -> "Carta";
            case TRANSFER -> "Bonifico";
            case VOUCHER -> "Voucher";
        };
    }

    private static String dash(String value) {
        return value != null && !value.isBlank() ? value : "—";
    }

    private static String buildFilename(User user) {
        String lastName = user.getLastName() != null
            ? user.getLastName().replaceAll("[^a-zA-Z0-9_-]", "_")
            : "cliente";
        return String.format("scheda_cliente_%d_%s.pdf", user.getClientCode(), lastName);
    }

    private UUID currentGymId() {
        StaffUserDetails details = (StaffUserDetails)
            SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return details.getGymId();
    }

    private static class SheetFooter extends PdfPageEventHelper {
        private final String gymName;
        private final Font footerFont = FontFactory.getFont(FontFactory.HELVETICA, 8, new Color(156, 163, 175));

        SheetFooter(String gymName) {
            this.gymName = gymName;
        }

        @Override
        public void onEndPage(PdfWriter writer, Document document) {
            PdfContentByte cb = writer.getDirectContent();
            cb.setColorStroke(new Color(229, 231, 235));
            cb.setLineWidth(0.5f);
            cb.moveTo(document.left(), document.bottom() - 10);
            cb.lineTo(document.right(), document.bottom() - 10);
            cb.stroke();

            String footerText = (gymName != null && !gymName.isBlank() ? gymName + " — " : "") + "Scheda cliente";
            ColumnText.showTextAligned(cb, Element.ALIGN_LEFT,
                new Phrase(footerText, footerFont),
                document.left(), document.bottom() - 22, 0);
            ColumnText.showTextAligned(cb, Element.ALIGN_RIGHT,
                new Phrase("Pagina " + writer.getPageNumber(), footerFont),
                document.right(), document.bottom() - 22, 0);
        }
    }
}
