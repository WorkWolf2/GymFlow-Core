package com.gymflow.app.members.dto;

import com.minegolem.backend.dto.response.ClientReturnPredictionResponse;
import com.gymflow.app.members.entity.MedicalCertificate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record UserResponse(
    UUID id,
    Long clientCode,
    String firstName,
    String lastName,
    String fullName,
    String email,
    String phone,
    LocalDate birthDate,
    String birthPlace,
    String birthProvince,
    String sex,
    String fiscalCode,
    String address,
    String parentName,
    String parentFiscalCode,
    boolean minor,
    String notes,
    String avatarPath,
    String docFrontPath,
    String docBackPath,
    boolean active,
    LocalDateTime createdAt,
    // computed
    boolean hasActiveSubscription,
    MedicalCertificate.Status certStatus,
    boolean hasCertificate,
    LocalDate certIssuedDate,
    LocalDate certExpiryDate,
    String certFilePath,
    String nfcTagUid,
    LocalDateTime lastAccessTime,
    Long daysSinceLastAccess,
    String timeAgoText,
    ClientReturnPredictionResponse returnPrediction,
    List<UserPackageInfo> activePackages
) {}

