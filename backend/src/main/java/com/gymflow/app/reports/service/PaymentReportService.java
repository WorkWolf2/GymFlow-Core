package com.gymflow.app.reports.service;

import com.lowagie.text.*;
import com.lowagie.text.pdf.*;
import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.payments.entity.Payment;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.payments.entity.PaymentMethod;
import com.gymflow.app.payments.entity.PaymentType;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.gym.GymSettingsService;
import com.gymflow.app.payments.repository.PaymentRepository;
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
public class PaymentReportService {

    private final PaymentRepository paymentRepository;
    private final GymRepository gymRepository;
    private final GymSettingsService gymSettingsService;

    @Transactional(readOnly = true)
    public void generateCsvReport(
            LocalDate from,
            LocalDate to,
            PaymentType type,
            PaymentMethod method,
            HttpServletResponse response
    ) throws IOException {
        UUID gymId = currentGymId();
        List<Payment> payments = loadFilteredPayments(gymId, from, to, type, method);

        DateTimeFormatter dtf = DateTimeFormatter.ofPattern("dd/MM/yyyy");
        List<String> headers = List.of("Data", "Tipo", "Cliente", "Metodo", "Note", "Importo");
        List<List<String>> rows = payments.stream().map(p -> {
            String typeStr = p.getType() == PaymentType.EXPENSE ? "Uscita" : "Incasso";
            String clientName = p.getUser() != null ? p.getUser().getFullName() : "—";
            String methodStr = translateMethod(p.getMethod());
            String notesStr = p.getNotes() != null && !p.getNotes().isBlank() ? p.getNotes() : "—";
            BigDecimal signedAmount = p.getType() == PaymentType.EXPENSE
                ? p.getAmount().negate()
                : p.getAmount();
            String amountStr = String.format(Locale.ITALY, "%.2f", signedAmount);
            return List.of(p.getPaymentDate().format(dtf), typeStr, clientName, methodStr, notesStr, amountStr);
        }).toList();

        String filename = String.format("report_incassi_%s_%s.csv", from, to);
        ReportExportHelper.writeCsv(response, filename, headers, rows);
    }

    @Transactional(readOnly = true)
    public void generatePdfReport(
            LocalDate from,
            LocalDate to,
            PaymentType type,
            PaymentMethod method,
            HttpServletResponse response
    ) throws IOException, DocumentException {
        UUID gymId = currentGymId();
        Gym gym = gymRepository.findById(gymId).orElseThrow();
        ReportExportHelper.GymHeaderInfo headerInfo =
            ReportExportHelper.GymHeaderInfo.from(gym, gymSettingsService.getSettings(gymId));

        List<Payment> payments = loadFilteredPayments(gymId, from, to, type, method);

        // Set response headers for PDF download
        response.setContentType("application/pdf");
        String filename = String.format("report_incassi_%s_%s.pdf", from, to);
        response.setHeader("Content-Disposition", "attachment; filename=\"" + filename + "\"");

        Document document = new Document(PageSize.A4, 36, 36, 54, 36);
        PdfWriter writer = PdfWriter.getInstance(document, response.getOutputStream());
        writer.setPageEvent(new PDFHeaderFooter(headerInfo.name()));
        
        document.open();
        
        // Define beautiful fonts
        Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18, new Color(15, 23, 42));
        Font subtitleFont = FontFactory.getFont(FontFactory.HELVETICA, 9.5f, new Color(100, 116, 139));
        Font headerFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, Color.WHITE);
        Font cellFont = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, new Color(30, 41, 59));
        Font totalFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9.5f, new Color(15, 23, 42));
        
        // 1. Header Section (Gym Name and Info from Settings)
        PdfPTable headerTable = new PdfPTable(2);
        headerTable.setWidthPercentage(100);
        headerTable.setSpacingAfter(8f);
        headerTable.setWidths(new float[]{1.2f, 0.8f});
        
        PdfPCell gymCell = ReportExportHelper.buildGymHeaderCell(headerInfo);
        headerTable.addCell(gymCell);
        
        // Title Cell
        PdfPCell titleCell = new PdfPCell();
        titleCell.setBorder(PdfPCell.NO_BORDER);
        
        Paragraph titleP = new Paragraph("REPORT MOVIMENTI CASSA", titleFont);
        titleP.setAlignment(Element.ALIGN_RIGHT);
        titleCell.addElement(titleP);
        
        Paragraph periodP = new Paragraph("Periodo: " + from.format(DateTimeFormatter.ofPattern("dd/MM/yyyy")) + " - " + to.format(DateTimeFormatter.ofPattern("dd/MM/yyyy")), subtitleFont);
        periodP.setAlignment(Element.ALIGN_RIGHT);
        titleCell.addElement(periodP);
        
        headerTable.addCell(titleCell);
        document.add(headerTable);
        
        // Add solid Indigo accent line
        PdfPTable lineTable = new PdfPTable(1);
        lineTable.setWidthPercentage(100);
        lineTable.setSpacingAfter(14f);
        PdfPCell lineCell = new PdfPCell();
        lineCell.setBackgroundColor(new Color(79, 70, 229));
        lineCell.setBorder(PdfPCell.NO_BORDER);
        lineCell.setFixedHeight(2.5f);
        lineTable.addCell(lineCell);
        document.add(lineTable);

        // 2. Summary Cards
        BigDecimal totalIncome = BigDecimal.ZERO;
        BigDecimal totalExpense = BigDecimal.ZERO;
        
        for (Payment p : payments) {
            if (p.getType() == PaymentType.EXPENSE) {
                totalExpense = totalExpense.add(p.getAmount());
            } else {
                totalIncome = totalIncome.add(p.getAmount());
            }
        }
        BigDecimal netTotal = totalIncome.subtract(totalExpense);
        
        NumberFormat currencyFormat = NumberFormat.getCurrencyInstance(Locale.ITALY);
        
        PdfPTable summaryTable = new PdfPTable(3);
        summaryTable.setWidthPercentage(100);
        summaryTable.setSpacingAfter(18f);
        summaryTable.setWidths(new float[]{1f, 1f, 1f});
        
        // Income Card
        PdfPCell incassiCard = new PdfPCell();
        incassiCard.setBackgroundColor(new Color(240, 253, 244)); // Light emerald
        incassiCard.setBorderColor(new Color(187, 247, 208));
        incassiCard.setBorderWidth(1f);
        incassiCard.setPadding(9f);
        incassiCard.addElement(new Paragraph("TOTALE INCASSI", FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, new Color(22, 101, 52))));
        incassiCard.addElement(new Paragraph(currencyFormat.format(totalIncome), FontFactory.getFont(FontFactory.HELVETICA_BOLD, 15, new Color(21, 128, 61))));
        summaryTable.addCell(incassiCard);
        
        // Expense Card
        PdfPCell usciteCard = new PdfPCell();
        usciteCard.setBackgroundColor(new Color(254, 242, 242)); // Light red
        usciteCard.setBorderColor(new Color(254, 202, 202));
        usciteCard.setBorderWidth(1f);
        usciteCard.setPadding(9f);
        usciteCard.addElement(new Paragraph("TOTALE USCITE", FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, new Color(185, 28, 28))));
        usciteCard.addElement(new Paragraph(currencyFormat.format(totalExpense), FontFactory.getFont(FontFactory.HELVETICA_BOLD, 15, new Color(185, 28, 28))));
        summaryTable.addCell(usciteCard);
        
        // Net Card
        PdfPCell nettoCard = new PdfPCell();
        nettoCard.setBackgroundColor(new Color(238, 242, 255)); // Light indigo
        nettoCard.setBorderColor(new Color(199, 210, 254));
        nettoCard.setBorderWidth(1f);
        nettoCard.setPadding(9f);
        nettoCard.addElement(new Paragraph("SALDO NETTO", FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, new Color(67, 56, 202))));
        nettoCard.addElement(new Paragraph(currencyFormat.format(netTotal), FontFactory.getFont(FontFactory.HELVETICA_BOLD, 15, new Color(79, 70, 229))));
        summaryTable.addCell(nettoCard);
        
        document.add(summaryTable);
        
        // 3. Transactions Table
        PdfPTable pdfTable = new PdfPTable(6);
        pdfTable.setWidthPercentage(100);
        pdfTable.setWidths(new float[]{1.4f, 1.1f, 2.5f, 1.4f, 3.2f, 1.4f});
        
        // Headers
        String[] headers = {"DATA", "TIPO", "CLIENTE", "METODO", "NOTE", "IMPORTO"};
        Color headerBg = new Color(30, 41, 59); // Slate 800
        
        for (String h : headers) {
            PdfPCell cell = new PdfPCell();
            cell.setBackgroundColor(headerBg);
            cell.setPadding(7f);
            cell.setBorderColor(new Color(51, 65, 85));
            
            Paragraph p = new Paragraph(h, headerFont);
            if (h.equals("IMPORTO")) {
                p.setAlignment(Element.ALIGN_RIGHT);
            } else {
                p.setAlignment(Element.ALIGN_LEFT);
            }
            cell.addElement(p);
            pdfTable.addCell(cell);
        }
        
        // Rows
        boolean alternate = false;
        DateTimeFormatter dtf = DateTimeFormatter.ofPattern("dd/MM/yyyy");
        
        for (Payment p : payments) {
            Color rowBg = alternate ? new Color(248, 250, 252) : Color.WHITE;
            alternate = !alternate;
            Color borderColor = new Color(226, 232, 240);
            
            // Date
            PdfPCell cDate = new PdfPCell();
            cDate.setBackgroundColor(rowBg);
            cDate.setPadding(6.5f);
            cDate.setBorderColor(borderColor);
            cDate.addElement(new Paragraph(p.getPaymentDate().format(dtf), cellFont));
            pdfTable.addCell(cDate);
            
            // Type
            String typeStr = p.getType() == PaymentType.EXPENSE ? "Uscita" : "Incasso";
            Color typeColor = p.getType() == PaymentType.EXPENSE ? new Color(220, 38, 38) : new Color(21, 128, 61);
            Font typeFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, typeColor);
            PdfPCell cType = new PdfPCell();
            cType.setBackgroundColor(rowBg);
            cType.setPadding(6.5f);
            cType.setBorderColor(borderColor);
            cType.addElement(new Paragraph(typeStr, typeFont));
            pdfTable.addCell(cType);
            
            // Client
            User user = p.getUser();
            String clientName = user != null ? user.getFullName() : "—";
            PdfPCell cClient = new PdfPCell();
            cClient.setBackgroundColor(rowBg);
            cClient.setPadding(6.5f);
            cClient.setBorderColor(borderColor);
            cClient.addElement(new Paragraph(clientName, cellFont));
            pdfTable.addCell(cClient);
            
            // Method
            String methodStr = translateMethod(p.getMethod());
            PdfPCell cMethod = new PdfPCell();
            cMethod.setBackgroundColor(rowBg);
            cMethod.setPadding(6.5f);
            cMethod.setBorderColor(borderColor);
            cMethod.addElement(new Paragraph(methodStr, cellFont));
            pdfTable.addCell(cMethod);
            
            // Notes
            String notesStr = p.getNotes() != null ? p.getNotes() : "—";
            PdfPCell cNotes = new PdfPCell();
            cNotes.setBackgroundColor(rowBg);
            cNotes.setPadding(6.5f);
            cNotes.setBorderColor(borderColor);
            cNotes.addElement(new Paragraph(notesStr, cellFont));
            pdfTable.addCell(cNotes);
            
            // Amount
            String amountStr = (p.getType() == PaymentType.EXPENSE ? "-" : "") + currencyFormat.format(p.getAmount());
            Font amountFont = p.getType() == PaymentType.EXPENSE 
                ? FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, new Color(220, 38, 38))
                : FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, new Color(21, 128, 61));
            PdfPCell cAmount = new PdfPCell();
            cAmount.setBackgroundColor(rowBg);
            cAmount.setPadding(6.5f);
            cAmount.setBorderColor(borderColor);
            Paragraph amountP = new Paragraph(amountStr, amountFont);
            amountP.setAlignment(Element.ALIGN_RIGHT);
            cAmount.addElement(amountP);
            pdfTable.addCell(cAmount);
        }
        
        // Total row
        PdfPCell cTotalLabel = new PdfPCell();
        cTotalLabel.setColspan(5);
        cTotalLabel.setBackgroundColor(new Color(241, 245, 249));
        cTotalLabel.setPadding(8.5f);
        cTotalLabel.setBorderColor(new Color(203, 213, 225));
        Paragraph totalLabelP = new Paragraph("TOTALE GENERALE NETTO", totalFont);
        totalLabelP.setAlignment(Element.ALIGN_RIGHT);
        cTotalLabel.addElement(totalLabelP);
        pdfTable.addCell(cTotalLabel);
        
        String netTotalStr = currencyFormat.format(netTotal);
        Font netTotalFont = netTotal.compareTo(BigDecimal.ZERO) >= 0
            ? FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10.5f, new Color(21, 128, 61))
            : FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10.5f, new Color(220, 38, 38));
        PdfPCell cTotalVal = new PdfPCell();
        cTotalVal.setBackgroundColor(new Color(241, 245, 249));
        cTotalVal.setPadding(8.5f);
        cTotalVal.setBorderColor(new Color(203, 213, 225));
        Paragraph totalValP = new Paragraph(netTotalStr, netTotalFont);
        totalValP.setAlignment(Element.ALIGN_RIGHT);
        cTotalVal.addElement(totalValP);
        pdfTable.addCell(cTotalVal);
        
        document.add(pdfTable);
        
        document.close();
    }
    
    private List<Payment> loadFilteredPayments(UUID gymId, LocalDate from, LocalDate to,
                                               PaymentType type, PaymentMethod method) {
        List<Payment> payments = paymentRepository.findByGymAndDateRange(gymId, from, to);
        if (type != null) {
            payments = payments.stream().filter(p -> p.getType() == type).toList();
        }
        if (method != null) {
            payments = payments.stream().filter(p -> p.getMethod() == method).toList();
        }
        return payments;
    }

    private static String translateMethod(PaymentMethod method) {
        return switch (method) {
            case CASH -> "Contanti";
            case CARD -> "Carta";
            case TRANSFER -> "Bonifico";
            case VOUCHER -> "Voucher";
        };
    }

    private UUID currentGymId() {
        StaffUserDetails details = (StaffUserDetails) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return details.getGymId();
    }

    // PDF Page Event Handler for Header & Footer
    private static class PDFHeaderFooter extends PdfPageEventHelper {
        private final String gymName;
        private final Font footerFont = FontFactory.getFont(FontFactory.HELVETICA, 8, new Color(156, 163, 175));

        public PDFHeaderFooter(String gymName) {
            this.gymName = gymName;
        }

        @Override
        public void onEndPage(PdfWriter writer, Document document) {
            PdfContentByte cb = writer.getDirectContent();
            
            // Draw thin gray line above footer
            cb.setColorStroke(new Color(229, 231, 235));
            cb.setLineWidth(0.5f);
            cb.moveTo(document.left(), document.bottom() - 10);
            cb.lineTo(document.right(), document.bottom() - 10);
            cb.stroke();

            // Footer text
            String footerText = String.format("%s - Generato il %s", 
                gymName, 
                LocalDate.now().format(DateTimeFormatter.ofPattern("dd/MM/yyyy"))
            );
            String pageText = String.format("Pagina %d", writer.getPageNumber());

            ColumnText.showTextAligned(cb, Element.ALIGN_LEFT, 
                new Phrase(footerText, footerFont), 
                document.left(), document.bottom() - 22, 0);

            ColumnText.showTextAligned(cb, Element.ALIGN_RIGHT, 
                new Phrase(pageText, footerFont), 
                document.right(), document.bottom() - 22, 0);
        }
    }
}
