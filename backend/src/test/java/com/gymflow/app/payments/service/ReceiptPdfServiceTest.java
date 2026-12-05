package com.gymflow.app.payments.service;

import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymSettingsService;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.payments.entity.PaymentMethod;
import com.gymflow.app.payments.entity.Receipt;
import com.lowagie.text.pdf.PdfReader;
import com.lowagie.text.pdf.parser.PdfTextExtractor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReceiptPdfServiceTest {

    @Mock
    private GymSettingsService gymSettingsService;

    @InjectMocks
    private ReceiptPdfService receiptPdfService;

    @Test
    void generateReceiptPdf_readsAsdAndTaxNoteFromGymSettingsService() throws Exception {
        UUID gymId = UUID.randomUUID();
        Gym gym = Gym.builder()
            .id(gymId)
            .name("Seed Gym")
            .address("Via Vecchia 1")
            .phone("0299887766")
            .email("info@atlasclub.it")
            .build();

        User user = User.builder()
            .id(UUID.randomUUID())
            .clientCode(105L)
            .firstName("Marco")
            .lastName("Neri")
            .fiscalCode("NREMRC90A01F205X")
            .build();

        Receipt receipt = Receipt.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .user(user)
            .receiptNumber(12)
            .receiptYear(2026)
            .receiptFormattedNumber("12/2026")
            .issueDate(LocalDate.of(2026, 12, 1))
            .amount(new BigDecimal("90.00"))
            .paymentMethod(PaymentMethod.CARD)
            .causale("Abbonamento Trimestrale")
            .stampDutyApplied(true)
            .build();

        when(gymSettingsService.getSettings(gymId)).thenReturn(Map.of(
            "asdName", "ASD Atlas Club",
            "asdLegalAddress", "Corso Italia 45, Torino",
            "asdFiscalCode", "97654320011",
            "asdVatNumber", "01234560019",
            "asdRasdNumber", "RASD-5544",
            "asdAffiliation", "CONI / ASI",
            "receiptTaxNote", "Nota fiscale personalizzata ASD Atlas."
        ));

        byte[] pdf = receiptPdfService.generateReceiptPdf(receipt);

        try (PdfReader reader = new PdfReader(pdf)) {
            String text = new PdfTextExtractor(reader).getTextFromPage(1);
            assertTrue(text.contains("ASD ATLAS CLUB"));
            assertTrue(text.contains("Corso Italia 45, Torino"));
            assertTrue(text.contains("97654320011"));
            assertTrue(text.contains("01234560019"));
            assertTrue(text.contains("RASD-5544"));
            assertTrue(text.contains("CONI / ASI"));
            assertTrue(text.contains("info@atlasclub.it"));
            assertTrue(text.contains("0299887766"));
            assertTrue(text.contains("Nota fiscale personalizzata ASD Atlas."));
            assertFalse(text.contains("SEED GYM"));
            assertFalse(text.contains("null"));
        }
    }

    @Test
    void generateReceiptPdf_fallsBackToGymColumnsWithoutNulls() throws Exception {
        UUID gymId = UUID.randomUUID();
        Gym gym = Gym.builder()
            .id(gymId)
            .name("Palestra Aurora")
            .address(null)
            .phone("0611223344")
            .email(null)
            .build();

        User user = User.builder()
            .id(UUID.randomUUID())
            .clientCode(200L)
            .firstName("Elena")
            .lastName("Bianchi")
            .build();

        Receipt receipt = Receipt.builder()
            .id(UUID.randomUUID())
            .gym(gym)
            .user(user)
            .receiptNumber(1)
            .receiptYear(2026)
            .receiptFormattedNumber("1/2026")
            .issueDate(LocalDate.of(2026, 12, 5))
            .amount(new BigDecimal("40.00"))
            .paymentMethod(PaymentMethod.CASH)
            .causale("Quota associativa")
            .stampDutyApplied(false)
            .build();

        when(gymSettingsService.getSettings(gymId)).thenReturn(Map.of());

        byte[] pdf = receiptPdfService.generateReceiptPdf(receipt);

        try (PdfReader reader = new PdfReader(pdf)) {
            String text = new PdfTextExtractor(reader).getTextFromPage(1);
            assertTrue(text.contains("PALESTRA AURORA"));
            assertTrue(text.contains("Tel: 0611223344"));
            assertFalse(text.contains("null"));
        }
    }
}
