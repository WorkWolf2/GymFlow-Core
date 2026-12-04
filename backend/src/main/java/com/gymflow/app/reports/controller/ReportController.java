package com.gymflow.app.reports.controller;

import com.lowagie.text.DocumentException;
import com.gymflow.app.reports.entity.ReportType;
import com.gymflow.app.members.service.ClientDetailedExcelService;
import com.gymflow.app.reports.service.ReportService;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.time.LocalDate;

@RestController
@RequestMapping("/api/reports")
@RequiredArgsConstructor
public class ReportController {

    private final ReportService reportService;
    private final ClientDetailedExcelService clientDetailedExcelService;

    @GetMapping("/csv")
    @PreAuthorize("hasAnyAuthority('USER_READ', 'SUBSCRIPTION_READ', 'ACCESS_READ')")
    public void downloadCsv(
        @RequestParam ReportType type,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        HttpServletResponse response
    ) throws IOException {
        reportService.generateCsv(type, from, to, response);
    }

    @GetMapping("/pdf")
    @PreAuthorize("hasAnyAuthority('USER_READ', 'SUBSCRIPTION_READ', 'ACCESS_READ')")
    public void download(
        @RequestParam ReportType type,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        HttpServletResponse response
    ) throws IOException, DocumentException {
        reportService.generate(type, from, to, response);
    }

    @GetMapping("/clients-detailed/excel")
    @PreAuthorize("hasAnyAuthority('USER_READ', 'SUBSCRIPTION_READ')")
    public void downloadDetailedClientsExcel(HttpServletResponse response) throws IOException {
        clientDetailedExcelService.exportDetailedClientsExcel(response);
    }
}
