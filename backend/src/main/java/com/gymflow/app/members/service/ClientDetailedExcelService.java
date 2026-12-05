package com.gymflow.app.members.service;

import com.gymflow.app.payments.repository.PaymentRepository;
import com.gymflow.app.payments.entity.Payment;
import com.gymflow.app.subscriptions.repository.SubscriptionRepository;
import com.gymflow.app.subscriptions.entity.SubscriptionType;
import com.gymflow.app.subscriptions.entity.Subscription;
import com.gymflow.app.members.repository.MedicalCertificateRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.members.entity.MedicalCertificate;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.members.entity.*;
import com.gymflow.app.subscriptions.entity.*;
import com.gymflow.app.payments.entity.*;
import com.gymflow.app.access.entity.*;
import com.gymflow.app.bookings.entity.*;
import com.gymflow.app.communications.entity.*;
import com.gymflow.app.core.gym.*;
import com.gymflow.app.core.staff.*;
import com.gymflow.app.shared.entity.*;
import com.gymflow.app.subscriptions.entity.SubscriptionTypeEnum;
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
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
public class ClientDetailedExcelService {

    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final PaymentRepository paymentRepository;
    private final MedicalCertificateRepository certificateRepository;

    @Transactional(readOnly = true)
    public void exportDetailedClientsExcel(HttpServletResponse response) throws IOException {
        UUID gymId = currentGymId();

        // 1. Carica tutti i clienti attivi/non cancellati della palestra
        List<User> clients = userRepository.findByGymIdAndDeletedAtIsNullOrderByLastNameAscFirstNameAsc(gymId);

        // 2. Carica tutti gli abbonamenti della palestra con Fetch per evitare N+1
        List<Subscription> subscriptions = subscriptionRepository.findAllByGymWithUserAndType(gymId);

        // 3. Carica i pagamenti collegati a subscriptions per determinare quanto effettivamente pagato
        List<Payment> payments = paymentRepository.findAllSubscriptionPaymentsByGym(gymId);
        Map<UUID, BigDecimal> paidAmountBySubId = new HashMap<>();
        for (Payment p : payments) {
            if (p.getSubscription() != null && p.getAmount() != null) {
                paidAmountBySubId.merge(p.getSubscription().getId(), p.getAmount(), BigDecimal::add);
            }
        }

        // Raggruppa abbonamenti per utente
        Map<UUID, List<Subscription>> subsByUserId = new HashMap<>();
        for (Subscription sub : subscriptions) {
            if (sub.getUser() != null) {
                subsByUserId.computeIfAbsent(sub.getUser().getId(), k -> new ArrayList<>()).add(sub);
            }
        }

        // 4. Carica certificati medici
        List<MedicalCertificate> certificates = certificateRepository.findAllByGymOrderByExpiryDateDesc(gymId);
        Map<UUID, MedicalCertificate> latestCertByUserId = new HashMap<>();
        for (MedicalCertificate mc : certificates) {
            if (mc.getUser() != null) {
                latestCertByUserId.putIfAbsent(mc.getUser().getId(), mc);
            }
        }

        LocalDate today = LocalDate.now();

        // Creazione Cartella Excel (Workbook) in streaming SXSSF
        SXSSFWorkbook workbook = new SXSSFWorkbook(100);
        try {
            Sheet sheet = workbook.createSheet("Report Clienti");
            sheet.setDisplayGridlines(true);

            // Stili
            Font titleFont = workbook.createFont();
            titleFont.setBold(true);
            titleFont.setFontHeightInPoints((short) 14);
            titleFont.setColor(IndexedColors.DARK_BLUE.getIndex());

            CellStyle titleStyle = workbook.createCellStyle();
            titleStyle.setFont(titleFont);

            Font headerFont = workbook.createFont();
            headerFont.setBold(true);
            headerFont.setColor(IndexedColors.WHITE.getIndex());

            // Stile Intestazione Anagrafica (Grigio scuro / Ardesia)
            CellStyle headerAnagraficaStyle = createHeaderStyle(workbook, IndexedColors.GREY_50_PERCENT.getIndex(), headerFont);

            // Stile Intestazione Quota Associativa (Ambra / Arancione scuro)
            CellStyle headerQuotaStyle = createHeaderStyle(workbook, IndexedColors.ORANGE.getIndex(), headerFont);

            // Stile Intestazione Abbonamento (Blu navy)
            CellStyle headerAbbonamentoStyle = createHeaderStyle(workbook, IndexedColors.ROYAL_BLUE.getIndex(), headerFont);

            // Stile Intestazione Certificato Medico (Verde scuro)
            CellStyle headerCertStyle = createHeaderStyle(workbook, IndexedColors.SEA_GREEN.getIndex(), headerFont);

            // Stili Dati
            CellStyle dataStyle = workbook.createCellStyle();
            setBorder(dataStyle);

            CellStyle dateStyle = workbook.createCellStyle();
            setBorder(dateStyle);
            dateStyle.setAlignment(HorizontalAlignment.CENTER);

            DataFormat df = workbook.createDataFormat();
            CellStyle currencyStyle = workbook.createCellStyle();
            setBorder(currencyStyle);
            currencyStyle.setDataFormat(df.getFormat("€#,##0.00"));
            currencyStyle.setAlignment(HorizontalAlignment.RIGHT);

            CellStyle centerStyle = workbook.createCellStyle();
            setBorder(centerStyle);
            centerStyle.setAlignment(HorizontalAlignment.CENTER);

            // Riga Titolo
            Row titleRow = sheet.createRow(0);
            Cell titleCell = titleRow.createCell(0);
            titleCell.setCellValue("REPORT DETTAGLIATO CLIENTI - GYMFLOW (Estrazione al " + today.format(DATE_FORMATTER) + ")");
            titleCell.setCellStyle(titleStyle);

            // Intestazioni Colonne
            String[] headers = {
                // Anagrafica Completa
                "Codice Cliente",
                "Cognome",
                "Nome",
                "Codice Fiscale",
                "Sesso",
                "Data di Nascita",
                "Età",
                "Luogo di Nascita",
                "Provincia Nascita",
                "Indirizzo",
                "Telefono",
                "Email",
                "Stato Anagrafica",
                "Minore",
                "Genitore (Nome)",
                "Genitore (Codice Fiscale)",

                // Quota Associativa (Assicurazione)
                "Quota Associativa - Piano",
                "Quota Associativa - Prezzo Listino",
                "Quota Associativa - Importo Pagato",
                "Quota Associativa - Data Inizio",
                "Quota Associativa - Data Scadenza",
                "Quota Associativa - Stato",

                // Abbonamento Attivo
                "Abbonamento - Tipologia",
                "Abbonamento - Piano",
                "Abbonamento - Prezzo Netto",
                "Abbonamento - Importo Pagato",
                "Abbonamento - Data Inizio",
                "Abbonamento - Data Scadenza",
                "Abbonamento - Ingressi Residui",
                "Abbonamento - Stato",

                // Certificato Medico
                "Certificato Medico - Scadenza",
                "Certificato Medico - Stato"
            };

            Row headerRow = sheet.createRow(2);
            headerRow.setHeightInPoints(24);

            for (int i = 0; i < headers.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(headers[i]);

                if (i <= 15) {
                    cell.setCellStyle(headerAnagraficaStyle);
                } else if (i <= 21) {
                    cell.setCellStyle(headerQuotaStyle);
                } else if (i <= 29) {
                    cell.setCellStyle(headerAbbonamentoStyle);
                } else {
                    cell.setCellStyle(headerCertStyle);
                }
            }

            int rowIdx = 3;

            for (User u : clients) {
                Row row = sheet.createRow(rowIdx++);

                List<Subscription> userSubs = subsByUserId.getOrDefault(u.getId(), Collections.emptyList());

                // 1. Quota Associativa (Assicurazione più recente / attuale)
                Subscription latestQuota = null;
                for (Subscription s : userSubs) {
                    if (s.getSubscriptionType() != null && s.getSubscriptionType().getType() == SubscriptionTypeEnum.ASSICURAZIONE) {
                        // userSubs è ordinata per startDate desc
                        if (latestQuota == null) {
                            latestQuota = s;
                        } else if (s.isActive() && !latestQuota.isActive()) {
                            latestQuota = s;
                        }
                    }
                }

                // 2. Abbonamento Attivo (se non c'è attivo, prendiamo il più recente)
                Subscription activeSub = null;
                for (Subscription s : userSubs) {
                    if (s.getSubscriptionType() != null && s.getSubscriptionType().getType() != SubscriptionTypeEnum.ASSICURAZIONE) {
                        if (s.isActive()) {
                            activeSub = s;
                            break;
                        }
                    }
                }
                if (activeSub == null) {
                    for (Subscription s : userSubs) {
                        if (s.getSubscriptionType() != null && s.getSubscriptionType().getType() != SubscriptionTypeEnum.ASSICURAZIONE) {
                            activeSub = s; // il più recente
                            break;
                        }
                    }
                }

                // 3. Certificato Medico
                MedicalCertificate cert = latestCertByUserId.get(u.getId());

                int col = 0;

                // --- ANAGRAFICA COMPLETA ---
                createCell(row, col++, u.getClientCode() != null ? String.valueOf(u.getClientCode()) : "", centerStyle);
                createCell(row, col++, value(u.getLastName()), dataStyle);
                createCell(row, col++, value(u.getFirstName()), dataStyle);
                createCell(row, col++, value(u.getFiscalCode()), centerStyle);
                createCell(row, col++, value(u.getSex()), centerStyle);
                createCell(row, col++, format(u.getBirthDate()), dateStyle);

                // Calcolo Età
                String ageStr = "";
                if (u.getBirthDate() != null) {
                    int age = today.getYear() - u.getBirthDate().getYear();
                    if (today.getDayOfYear() < u.getBirthDate().getDayOfYear()) {
                        age--;
                    }
                    ageStr = String.valueOf(age);
                }
                createCell(row, col++, ageStr, centerStyle);

                createCell(row, col++, value(u.getBirthPlace()), dataStyle);
                createCell(row, col++, value(u.getBirthProvince()), centerStyle);
                createCell(row, col++, value(u.getAddress()), dataStyle);
                createCell(row, col++, value(u.getPhone()), dataStyle);
                createCell(row, col++, value(u.getEmail()), dataStyle);
                createCell(row, col++, u.isActive() ? "Attivo" : "Inattivo", centerStyle);
                createCell(row, col++, u.isMinor() ? "Sì" : "No", centerStyle);
                createCell(row, col++, value(u.getParentName()), dataStyle);
                createCell(row, col++, value(u.getParentFiscalCode()), centerStyle);

                // --- QUOTA ASSOCIATIVA (ASSICURAZIONE) ---
                if (latestQuota != null) {
                    createCell(row, col++, latestQuota.getSubscriptionType().getName(), dataStyle);
                    
                    // Prezzo
                    Cell cPrice = row.createCell(col++);
                    cPrice.setCellValue(latestQuota.getPrice() != null ? latestQuota.getPrice().doubleValue() : 0.0);
                    cPrice.setCellStyle(currencyStyle);

                    // Importo Pagato (dai pagamenti registrati, oppure price)
                    BigDecimal paid = paidAmountBySubId.getOrDefault(latestQuota.getId(), latestQuota.getPrice() != null ? latestQuota.getPrice() : BigDecimal.ZERO);
                    Cell cPaid = row.createCell(col++);
                    cPaid.setCellValue(paid.doubleValue());
                    cPaid.setCellStyle(currencyStyle);

                    createCell(row, col++, format(latestQuota.getStartDate()), dateStyle);
                    createCell(row, col++, format(latestQuota.getEndDate()), dateStyle);

                    String quotaStatus;
                    if (latestQuota.isActive()) {
                        quotaStatus = "Attiva";
                    } else if (latestQuota.isExpired()) {
                        quotaStatus = "Scaduta (" + format(latestQuota.getEndDate()) + ")";
                    } else if (latestQuota.isCurrentlySuspended()) {
                        quotaStatus = "Sospesa";
                    } else {
                        quotaStatus = "Non attiva";
                    }
                    createCell(row, col++, quotaStatus, centerStyle);
                } else {
                    createCell(row, col++, "Assente", dataStyle);
                    createCell(row, col++, "", currencyStyle);
                    createCell(row, col++, "", currencyStyle);
                    createCell(row, col++, "", dateStyle);
                    createCell(row, col++, "", dateStyle);
                    createCell(row, col++, "Non presente", centerStyle);
                }

                // --- ABBONAMENTO ---
                if (activeSub != null) {
                    SubscriptionType subType = activeSub.getSubscriptionType();
                    createCell(row, col++, subType != null && subType.getType() != null ? subType.getType().name() : "ABBONAMENTO", centerStyle);
                    createCell(row, col++, subType != null ? subType.getName() : "", dataStyle);

                    Cell cSubPrice = row.createCell(col++);
                    cSubPrice.setCellValue(activeSub.getPrice() != null ? activeSub.getPrice().doubleValue() : 0.0);
                    cSubPrice.setCellStyle(currencyStyle);

                    BigDecimal subPaid = paidAmountBySubId.getOrDefault(activeSub.getId(), activeSub.getPrice() != null ? activeSub.getPrice() : BigDecimal.ZERO);
                    Cell cSubPaid = row.createCell(col++);
                    cSubPaid.setCellValue(subPaid.doubleValue());
                    cSubPaid.setCellStyle(currencyStyle);

                    createCell(row, col++, format(activeSub.getStartDate()), dateStyle);
                    createCell(row, col++, format(activeSub.getEndDate()), dateStyle);

                    // Ingressi residui per pacchetto
                    String entriesStr = "";
                    if (subType != null && subType.getType() == SubscriptionTypeEnum.PACCHETTO) {
                        entriesStr = (activeSub.getRemainingEntries() != null ? activeSub.getRemainingEntries() : 0) +
                                     " / " +
                                     (activeSub.getTotalEntries() != null ? activeSub.getTotalEntries() : 0);
                    }
                    createCell(row, col++, entriesStr, centerStyle);

                    String subStatus;
                    if (activeSub.isActive()) {
                        subStatus = "Attivo";
                    } else if (activeSub.isExpired()) {
                        subStatus = "Scaduto (" + format(activeSub.getEndDate()) + ")";
                    } else if (activeSub.isCurrentlySuspended()) {
                        subStatus = "Sospeso";
                    } else if (activeSub.isExhausted()) {
                        subStatus = "Esaurito";
                    } else {
                        subStatus = "Non attivo";
                    }
                    createCell(row, col++, subStatus, centerStyle);
                } else {
                    createCell(row, col++, "Nessuno", centerStyle);
                    createCell(row, col++, "", dataStyle);
                    createCell(row, col++, "", currencyStyle);
                    createCell(row, col++, "", currencyStyle);
                    createCell(row, col++, "", dateStyle);
                    createCell(row, col++, "", dateStyle);
                    createCell(row, col++, "", centerStyle);
                    createCell(row, col++, "Nessun abbonamento", centerStyle);
                }

                // --- CERTIFICATO MEDICO ---
                if (cert != null) {
                    createCell(row, col++, format(cert.getExpiryDate()), dateStyle);
                    String certStatus = cert.isValid() ? "Valido" : "Scaduto (" + format(cert.getExpiryDate()) + ")";
                    createCell(row, col++, certStatus, centerStyle);
                } else {
                    createCell(row, col++, "Mancante", dateStyle);
                    createCell(row, col++, "Non presente", centerStyle);
                }
            }

            // Larghezza deterministica delle colonne (compatibile con SXSSFSheet)
            for (int i = 0; i < headers.length; i++) {
                int colWidth = Math.min(Math.max((headers[i].length() + 4) * 256, 3600), 12000);
                sheet.setColumnWidth(i, colWidth);
            }

            // Preparazione HTTP response
            String filename = "report_clienti_dettagliato_" + today.format(DateTimeFormatter.ofPattern("yyyyMMdd")) + ".xlsx";
            response.setContentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            response.setHeader("Content-Disposition", "attachment; filename=\"" + filename + "\"");

            workbook.write(response.getOutputStream());
            response.flushBuffer();
        } finally {
            workbook.dispose();
            workbook.close();
        }
    }

    private CellStyle createHeaderStyle(Workbook workbook, short bgColor, Font font) {
        CellStyle style = workbook.createCellStyle();
        style.setFillForegroundColor(bgColor);
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        style.setFont(font);
        style.setAlignment(HorizontalAlignment.CENTER);
        style.setVerticalAlignment(VerticalAlignment.CENTER);
        setBorder(style);
        return style;
    }

    private void setBorder(CellStyle style) {
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
        style.setTopBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
        style.setBottomBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
        style.setLeftBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
        style.setRightBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
    }

    private void createCell(Row row, int column, String value, CellStyle style) {
        Cell cell = row.createCell(column);
        cell.setCellValue(value != null ? value : "");
        cell.setCellStyle(style);
    }

    private String value(String str) {
        return str != null ? str : "";
    }

    private String format(LocalDate date) {
        return date != null ? date.format(DATE_FORMATTER) : "";
    }

    private UUID currentGymId() {
        StaffUserDetails principal = (StaffUserDetails) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return principal.getGymId();
    }
}
