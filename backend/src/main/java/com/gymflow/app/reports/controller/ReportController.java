package com.gymflow.app.reports.controller;

import com.lowagie.text.DocumentException;
import com.gymflow.app.core.auth.StaffUserDetails;
import com.gymflow.app.platform.service.EntitlementService;
import com.gymflow.app.reports.entity.ReportType;
import com.gymflow.app.members.service.ClientDetailedExcelService;
import com.gymflow.app.reports.service.ReportService;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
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

    @Autowired(required = false)
    private EntitlementService entitlementService;

    private void requireReportsFeature(StaffUserDetails userDetails) {
        if (entitlementService != null && userDetails != null) {
            entitlementService.requireFeature(userDetails.getGymId(), "ADVANCED_REPORTS");
        }
    }

    @GetMapping("/csv")
    @PreAuthorize("hasAnyAuthority('USER_READ', 'SUBSCRIPTION_READ', 'ACCESS_READ')")
    public void downloadCsv(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @RequestParam ReportType type,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        HttpServletResponse response
    ) throws IOException {
        requireReportsFeature(userDetails);
        reportService.generateCsv(type, from, to, response);
    }

    @GetMapping("/pdf")
    @PreAuthorize("hasAnyAuthority('USER_READ', 'SUBSCRIPTION_READ', 'ACCESS_READ')")
    public void download(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        @RequestParam ReportType type,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        HttpServletResponse response
    ) throws IOException, DocumentException {
        requireReportsFeature(userDetails);
        reportService.generate(type, from, to, response);
    }

    @GetMapping("/clients-detailed/excel")
    @PreAuthorize("hasAnyAuthority('USER_READ', 'SUBSCRIPTION_READ')")
    public void downloadDetailedClientsExcel(
        @AuthenticationPrincipal StaffUserDetails userDetails,
        HttpServletResponse response
    ) throws IOException {
        requireReportsFeature(userDetails);
        clientDetailedExcelService.exportDetailedClientsExcel(response);
    }
}
