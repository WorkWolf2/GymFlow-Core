package com.gymflow.app.platform.service;

import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.core.gym.GymCounter;
import com.gymflow.app.core.gym.GymCounterId;
import com.gymflow.app.core.gym.GymCounterRepository;
import com.gymflow.app.core.gym.GymRepository;
import com.gymflow.app.core.staff.Role;
import com.gymflow.app.core.staff.RoleRepository;
import com.gymflow.app.core.staff.StaffGymMembership;
import com.gymflow.app.core.staff.StaffGymMembershipRepository;
import com.gymflow.app.core.staff.StaffUser;
import com.gymflow.app.core.staff.StaffUserRepository;
import com.gymflow.app.members.repository.UserRepository;
import com.gymflow.app.platform.entity.PlatformAdmin;
import com.gymflow.app.platform.entity.PlatformAuditLog;
import com.gymflow.app.platform.entity.SaasSubscription;
import com.gymflow.app.platform.entity.TenantPlan;
import com.gymflow.app.platform.repository.PlatformAdminRepository;
import com.gymflow.app.platform.repository.PlatformAuditLogRepository;
import com.gymflow.app.platform.repository.SaasSubscriptionRepository;
import com.gymflow.app.platform.repository.TenantPlanRepository;
import com.gymflow.app.shared.exception.BusinessException;
import com.gymflow.app.shared.exception.ResourceNotFoundException;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@Service
@RequiredArgsConstructor
public class PlatformTenantService {

    private final GymRepository gymRepository;
    private final TenantPlanRepository tenantPlanRepository;
    private final SaasSubscriptionRepository saasSubscriptionRepository;
    private final StaffUserRepository staffUserRepository;
    private final StaffGymMembershipRepository membershipRepository;
    private final RoleRepository roleRepository;
    private final UserRepository userRepository;
    private final GymCounterRepository gymCounterRepository;
    private final PlatformAdminRepository platformAdminRepository;
    private final PlatformAuditLogRepository platformAuditLogRepository;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbcTemplate;

    public record CreateTenantRequest(
        String name,
        String slug,
        String email,
        String phone,
        String address,
        String planCode,
        Integer months,
        Integer trialDays,
        String adminEmail,
        String adminPassword,
        String adminFirstName,
        String adminLastName
    ) {}

    public record ExtendLicenseRequest(Integer months, OffsetDateTime expiresAt) {}

    public record ChangePlanRequest(@NotBlank String planCode) {}

    public record ResetAdminPasswordRequest(
        @NotBlank @jakarta.validation.constraints.Size(min = 8, max = 128) String newPassword,
        Boolean requireChange
    ) {}

    public record CreatePlanRequest(
        @NotBlank @Size(max = 50) @Pattern(regexp = "^[A-Za-z0-9_-]{2,50}$") String code,
        @NotBlank @Size(max = 100) String name,
        @DecimalMin("0.00") BigDecimal monthlyPrice,
        @DecimalMin("0.00") BigDecimal annualPrice,
        @Min(1) Integer maxActiveMembers,
        @Min(1) Integer maxStaffUsers,
        @Min(1) Integer maxStorageMb,
        @Min(0) Integer maxBridges,
        Map<String, Object> features,
        Boolean active
    ) {}

    public record UpdatePlanRequest(
        String name,
        BigDecimal monthlyPrice,
        BigDecimal annualPrice,
        Integer maxActiveMembers,
        Integer maxStaffUsers,
        Integer maxStorageMb,
        Integer maxBridges,
        Map<String, Object> features,
        Boolean active
    ) {}

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listTenants() {
        OffsetDateTime now = OffsetDateTime.now();
        return gymRepository.findAll().stream()
            .map(gym -> {
                SaasSubscription sub = saasSubscriptionRepository.findTopByGymIdOrderByCreatedAtDesc(gym.getId()).orElse(null);
                long activeMembers = userRepository.countByGymIdAndActiveTrueAndDeletedAtIsNull(gym.getId());
                long staffCount = staffUserRepository.findByGymId(gym.getId()).size();
                boolean onboardingCompleted = gym.getSettings() != null
                    && Boolean.TRUE.equals(gym.getSettings().get("onboardingCompleted"));

                Map<String, Object> row = new HashMap<>();
                row.put("id", gym.getId());
                row.put("name", gym.getName());
                row.put("slug", gym.getSlug());
                row.put("email", gym.getEmail());
                row.put("status", gym.getStatus());
                row.put("active", gym.isActive());
                row.put("activeMembers", activeMembers);
                row.put("activeMembersCount", activeMembers);
                row.put("maxActiveMembers", sub != null && sub.getPlan() != null ? sub.getPlan().getMaxActiveMembers() : null);
                row.put("staffCount", staffCount);
                row.put("onboardingCompleted", onboardingCompleted);
                row.put("subscriptionId", sub != null ? sub.getId() : null);
                row.put("licenseCode", formatLicenseCode(sub));
                row.put("licenseStatus", resolveLicenseStatus(gym, sub, now));
                row.put("planCode", sub != null ? sub.getPlan().getCode() : "NONE");
                row.put("planName", sub != null ? sub.getPlan().getName() : "Nessuno");
                row.put("subscriptionStatus", sub != null ? sub.getStatus() : "NONE");
                row.put("currentPeriodEnd", sub != null ? sub.getCurrentPeriodEnd() : null);
                row.put("expiresAt", sub != null ? sub.getCurrentPeriodEnd() : null);
                row.put("trialEndsAt", sub != null ? sub.getTrialEndsAt() : null);
                row.put("createdAt", gym.getCreatedAt());
                return row;
            })
            .toList();
    }

    @Transactional
    public Map<String, Object> provisionTenant(CreateTenantRequest req, UUID platformAdminId) {
        if (req.name() == null || req.name().isBlank()) {
            throw new BusinessException("Il nome della palestra è obbligatorio");
        }
        String slug = normalizeSlug(req.slug());
        if (gymRepository.findBySlugIgnoreCase(slug).isPresent()) {
            throw new BusinessException("Slug già in uso: " + slug);
        }
        if (req.adminEmail() == null || req.adminEmail().isBlank()) {
            throw new BusinessException("Email admin iniziale obbligatoria");
        }

        String planCode = (req.planCode() != null && !req.planCode().isBlank())
            ? req.planCode().trim().toUpperCase(Locale.ROOT)
            : "BASE";
        TenantPlan plan = tenantPlanRepository.findByCodeIgnoreCase(planCode)
            .orElseThrow(() -> new ResourceNotFoundException("Piano non trovato: " + planCode));

        Map<String, Object> initialSettings = new HashMap<>();
        initialSettings.put("onboardingCompleted", false);

        Gym gym = gymRepository.save(Gym.builder()
            .name(req.name().trim())
            .slug(slug)
            .email(req.email() != null ? req.email().trim() : null)
            .phone(req.phone() != null ? req.phone().trim() : null)
            .address(req.address() != null ? req.address().trim() : null)
            .status("ONBOARDING")
            .active(true)
            .settings(initialSettings)
            .build());

        if (!gymCounterRepository.existsById(new GymCounterId(gym.getId(), "CLIENT_CODE"))) {
            gymCounterRepository.save(GymCounter.builder().gymId(gym.getId()).counterKey("CLIENT_CODE").lastValue(0L).build());
        }

        OffsetDateTime now = OffsetDateTime.now();
        boolean isTrial = req.trialDays() != null && req.trialDays() > 0;
        int months = (req.months() != null && req.months() > 0) ? req.months() : 1;

        SaasSubscription sub = saasSubscriptionRepository.save(SaasSubscription.builder()
            .gym(gym)
            .plan(plan)
            .status(isTrial ? "TRIAL" : "ACTIVE")
            .trialEndsAt(isTrial ? now.plusDays(req.trialDays()) : null)
            .currentPeriodStart(now)
            .currentPeriodEnd(isTrial ? now.plusDays(req.trialDays()) : now.plusMonths(months))
            .build());

        Role adminRole = roleRepository.findByName("ADMIN")
            .orElseThrow(() -> new IllegalStateException("Ruolo di sistema ADMIN mancante"));

        String normalizedAdminEmail = req.adminEmail().trim().toLowerCase(Locale.ROOT);
        StaffUser staffUser = staffUserRepository.findByEmailIgnoreCaseAndActiveTrue(normalizedAdminEmail).orElse(null);
        if (staffUser == null) {
            if (req.adminPassword() == null || req.adminPassword().length() < 8) {
                throw new BusinessException("La password iniziale admin deve avere almeno 8 caratteri");
            }
            staffUser = staffUserRepository.save(StaffUser.builder()
                .gym(gym)
                .email(normalizedAdminEmail)
                .passwordHash(passwordEncoder.encode(req.adminPassword()))
                .firstName(req.adminFirstName() != null && !req.adminFirstName().isBlank() ? req.adminFirstName().trim() : "Admin")
                .lastName(req.adminLastName() != null ? req.adminLastName().trim() : gym.getName())
                .role(adminRole)
                .active(true)
                .mustChangePassword(true)
                .build());
        }

        membershipRepository.save(StaffGymMembership.builder()
            .staffUser(staffUser)
            .gym(gym)
            .role(adminRole)
            .active(true)
            .isDefault(staffUser.getGym().getId().equals(gym.getId()))
            .build());

        audit(platformAdminId, gym, "TENANT_PROVISIONED", Map.of("slug", slug, "plan", plan.getCode(), "subStatus", sub.getStatus()));
        return Map.of(
            "gymId", gym.getId(),
            "slug", gym.getSlug(),
            "status", gym.getStatus(),
            "planCode", plan.getCode(),
            "currentPeriodEnd", sub.getCurrentPeriodEnd()
        );
    }

    @Transactional
    public Map<String, Object> resetTenantAdminPassword(UUID gymId, ResetAdminPasswordRequest req, UUID platformAdminId) {
        Gym gym = gymRepository.findById(gymId)
            .orElseThrow(() -> ResourceNotFoundException.of("Gym", gymId));

        List<StaffUser> staffList = staffUserRepository.findByGymId(gymId);
        StaffUser adminUser = staffList.stream()
            .filter(u -> u.isActive() && u.getRole() != null && "ADMIN".equalsIgnoreCase(u.getRole().getName()))
            .findFirst()
            .or(() -> staffList.stream()
                .filter(u -> u.getRole() != null && "ADMIN".equalsIgnoreCase(u.getRole().getName()))
                .findFirst())
            .or(() -> staffList.stream().findFirst())
            .orElseThrow(() -> new ResourceNotFoundException("Nessun operatore trovato per la palestra " + gym.getName()));

        boolean requireChange = req.requireChange() == null || req.requireChange();
        adminUser.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        adminUser.setMustChangePassword(requireChange);
        adminUser.setTokenVersion(adminUser.getTokenVersion() + 1);
        staffUserRepository.save(adminUser);

        audit(platformAdminId, gym, "TENANT_ADMIN_PASSWORD_RESET", Map.of(
            "adminEmail", adminUser.getEmail(),
            "requireChange", requireChange
        ));
        return Map.of(
            "gymId", gymId,
            "adminEmail", adminUser.getEmail(),
            "mustChangePassword", requireChange
        );
    }

    @Transactional
    public Map<String, Object> extendLicense(UUID gymId, ExtendLicenseRequest req, UUID platformAdminId) {
        Gym gym = gymRepository.findById(gymId).orElseThrow(() -> ResourceNotFoundException.of("Gym", gymId));
        SaasSubscription sub = saasSubscriptionRepository.findTopByGymIdOrderByCreatedAtDesc(gymId)
            .orElseThrow(() -> new ResourceNotFoundException("Abbonamento SaaS non trovato per palestra " + gymId));

        OffsetDateTime now = OffsetDateTime.now();
        OffsetDateTime newEnd;
        if (req.expiresAt() != null) {
            newEnd = req.expiresAt();
        } else if (req.months() != null && req.months() > 0) {
            OffsetDateTime base = (sub.getCurrentPeriodEnd() != null && sub.getCurrentPeriodEnd().isAfter(now))
                ? sub.getCurrentPeriodEnd()
                : now;
            newEnd = base.plusMonths(req.months());
        } else {
            throw new BusinessException("Specificare almeno months > 0 oppure expiresAt");
        }

        sub.setStatus("ACTIVE");
        sub.setCurrentPeriodEnd(newEnd);
        saasSubscriptionRepository.save(sub);

        if (!gym.isActive() || "SUSPENDED".equalsIgnoreCase(gym.getStatus())) {
            gym.setActive(true);
            gym.setStatus("ACTIVE");
            gym.setSuspendedAt(null);
            gymRepository.save(gym);
        }

        audit(platformAdminId, gym, "LICENSE_EXTENDED", Map.of("newEnd", newEnd.toString()));
        return Map.of("gymId", gymId, "status", sub.getStatus(), "currentPeriodEnd", newEnd);
    }

    @Transactional
    public Map<String, Object> changePlan(UUID gymId, String planCode, UUID platformAdminId) {
        if (planCode == null || planCode.isBlank()) {
            throw new BusinessException("Codice piano obbligatorio");
        }
        Gym gym = gymRepository.findById(gymId).orElseThrow(() -> ResourceNotFoundException.of("Gym", gymId));
        String normalizedCode = planCode.trim().toUpperCase(Locale.ROOT);
        TenantPlan plan = tenantPlanRepository.findByCodeIgnoreCase(normalizedCode)
            .orElseThrow(() -> new ResourceNotFoundException("Piano non trovato: " + normalizedCode));
        if (!plan.isActive()) {
            throw new BusinessException("Piano non attivo: " + plan.getCode());
        }
        SaasSubscription sub = saasSubscriptionRepository.findTopByGymIdOrderByCreatedAtDesc(gymId)
            .orElseThrow(() -> new ResourceNotFoundException("Abbonamento SaaS non trovato"));

        String previousPlanCode = sub.getPlan() != null ? sub.getPlan().getCode() : null;
        sub.setPlan(plan);
        saasSubscriptionRepository.save(sub);
        audit(platformAdminId, gym, "PLAN_CHANGED", Map.of(
            "previousPlanCode", previousPlanCode != null ? previousPlanCode : "NONE",
            "planCode", plan.getCode(),
            "planName", plan.getName()
        ));
        Map<String, Object> res = new HashMap<>();
        res.put("gymId", gymId);
        res.put("subscriptionId", sub.getId());
        res.put("licenseCode", formatLicenseCode(sub));
        res.put("planCode", plan.getCode());
        res.put("planName", plan.getName());
        res.put("licenseStatus", resolveLicenseStatus(gym, sub, OffsetDateTime.now()));
        res.put("subscriptionStatus", sub.getStatus());
        res.put("currentPeriodEnd", sub.getCurrentPeriodEnd());
        res.put("expiresAt", sub.getCurrentPeriodEnd());
        res.put("trialEndsAt", sub.getTrialEndsAt());
        return res;
    }

    @Transactional
    public void suspendTenant(UUID gymId, String reason, UUID platformAdminId) {
        Gym gym = gymRepository.findById(gymId).orElseThrow(() -> ResourceNotFoundException.of("Gym", gymId));
        gym.setActive(false);
        gym.setStatus("SUSPENDED");
        gym.setSuspendedAt(OffsetDateTime.now());
        gymRepository.save(gym);

        saasSubscriptionRepository.findTopByGymIdOrderByCreatedAtDesc(gymId).ifPresent(sub -> {
            sub.setStatus("SUSPENDED");
            saasSubscriptionRepository.save(sub);
        });

        audit(platformAdminId, gym, "TENANT_SUSPENDED", Map.of("reason", reason != null ? reason : "manual"));
    }

    @Transactional
    public void activateTenant(UUID gymId, UUID platformAdminId) {
        Gym gym = gymRepository.findById(gymId).orElseThrow(() -> ResourceNotFoundException.of("Gym", gymId));
        gym.setActive(true);
        gym.setStatus("ACTIVE");
        gym.setSuspendedAt(null);
        gymRepository.save(gym);

        saasSubscriptionRepository.findTopByGymIdOrderByCreatedAtDesc(gymId).ifPresent(sub -> {
            if ("SUSPENDED".equalsIgnoreCase(sub.getStatus())) {
                sub.setStatus("ACTIVE");
                saasSubscriptionRepository.save(sub);
            }
        });

        audit(platformAdminId, gym, "TENANT_ACTIVATED", Map.of());
    }

    @Transactional(readOnly = true)
    public List<TenantPlan> listPlans() {
        return tenantPlanRepository.findAll();
    }

    @Transactional
    public TenantPlan createPlan(CreatePlanRequest req, UUID platformAdminId) {
        String code = req.code().trim().toUpperCase(Locale.ROOT);
        if (tenantPlanRepository.findByCodeIgnoreCase(code).isPresent()) {
            throw new BusinessException("Codice piano già esistente: " + code);
        }
        TenantPlan plan = TenantPlan.builder()
            .code(code)
            .name(req.name().trim())
            .monthlyPrice(req.monthlyPrice() != null ? req.monthlyPrice() : BigDecimal.ZERO)
            .annualPrice(req.annualPrice() != null ? req.annualPrice() : BigDecimal.ZERO)
            .maxActiveMembers(req.maxActiveMembers())
            .maxStaffUsers(req.maxStaffUsers())
            .maxStorageMb(req.maxStorageMb())
            .maxBridges(req.maxBridges())
            .features(req.features() != null ? req.features() : Map.of())
            .active(req.active() == null || req.active())
            .build();
        TenantPlan saved = tenantPlanRepository.save(plan);
        audit(platformAdminId, null, "PLAN_CREATED", Map.of(
            "planId", saved.getId().toString(),
            "code", saved.getCode(),
            "name", saved.getName()
        ));
        return saved;
    }

    @Transactional
    public TenantPlan updatePlan(UUID planId, UpdatePlanRequest req, UUID platformAdminId) {
        TenantPlan plan = tenantPlanRepository.findById(planId)
            .orElseThrow(() -> ResourceNotFoundException.of("TenantPlan", planId));
        if (req.name() != null && !req.name().isBlank()) plan.setName(req.name().trim());
        if (req.monthlyPrice() != null) plan.setMonthlyPrice(req.monthlyPrice());
        if (req.annualPrice() != null) plan.setAnnualPrice(req.annualPrice());
        plan.setMaxActiveMembers(req.maxActiveMembers());
        plan.setMaxStaffUsers(req.maxStaffUsers());
        plan.setMaxStorageMb(req.maxStorageMb());
        plan.setMaxBridges(req.maxBridges());
        if (req.features() != null) plan.setFeatures(req.features());
        if (req.active() != null) plan.setActive(req.active());

        TenantPlan saved = tenantPlanRepository.save(plan);
        audit(platformAdminId, null, "PLAN_UPDATED", Map.of("planCode", saved.getCode()));
        return saved;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getUsageSummary() {
        List<Gym> gyms = gymRepository.findAll();
        long activeGyms = gyms.stream().filter(g -> g.isActive() && !"SUSPENDED".equalsIgnoreCase(g.getStatus())).count();
        long suspendedGyms = gyms.size() - activeGyms;
        long totalActiveMembers = gyms.stream()
            .mapToLong(g -> userRepository.countByGymIdAndActiveTrueAndDeletedAtIsNull(g.getId()))
            .sum();

        List<Map<String, Object>> recentAudit = platformAuditLogRepository.findTop50ByOrderByCreatedAtDesc().stream()
            .map(a -> Map.<String, Object>of(
                "id", a.getId(),
                "action", a.getAction(),
                "targetGym", a.getTargetGym() != null ? a.getTargetGym().getName() : "-",
                "metadata", a.getMetadata() != null ? a.getMetadata() : Map.of(),
                "createdAt", a.getCreatedAt()
            ))
            .toList();

        return Map.of(
            "totalGyms", gyms.size(),
            "activeGyms", activeGyms,
            "suspendedGyms", suspendedGyms,
            "totalActiveMembers", totalActiveMembers,
            "recentAudit", recentAudit
        );
    }

    @Transactional
    public byte[] exportTenantZip(UUID gymId, UUID platformAdminId) {
        Gym gym = gymRepository.findById(gymId)
            .orElseThrow(() -> new ResourceNotFoundException("Palestra non trovata: " + gymId));

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
            writeZipCsv(zos, "gym-info.csv",
                "SELECT id, name, slug, email, phone, address, status, active, created_at FROM gyms WHERE id = ?",
                gymId);
            writeZipCsv(zos, "users.csv",
                "SELECT * FROM users WHERE gym_id = ?",
                gymId);
            writeZipCsv(zos, "subscriptions.csv",
                "SELECT * FROM subscriptions WHERE gym_id = ?",
                gymId);
            writeZipCsv(zos, "payments.csv",
                "SELECT * FROM payments WHERE gym_id = ?",
                gymId);
            writeZipCsv(zos, "receipts.csv",
                "SELECT * FROM receipts WHERE gym_id = ?",
                gymId);
            writeZipCsv(zos, "audit-logs.csv",
                "SELECT * FROM audit_logs WHERE gym_id = ? ORDER BY created_at DESC",
                gymId);
        } catch (IOException e) {
            throw new IllegalStateException("Errore generazione export GDPR tenant", e);
        }

        audit(platformAdminId, gym, "TENANT_GDPR_EXPORTED", Map.of("slug", gym.getSlug()));
        return baos.toByteArray();
    }

    @Transactional
    public void purgeTenant(UUID gymId, String confirmSlug, UUID platformAdminId) {
        Gym gym = gymRepository.findById(gymId)
            .orElseThrow(() -> new ResourceNotFoundException("Palestra non trovata: " + gymId));
        if (confirmSlug == null || !confirmSlug.trim().equalsIgnoreCase(gym.getSlug())) {
            throw new BusinessException("Conferma slug non valida per eliminazione definitiva tenant");
        }
        String slug = gym.getSlug();
        String name = gym.getName();
        audit(platformAdminId, null, "TENANT_GDPR_PURGED", Map.of("gymId", gymId.toString(), "slug", slug, "name", name));
        gymRepository.delete(gym);
    }

    private void writeZipCsv(ZipOutputStream zos, String filename, String sql, UUID gymId) throws IOException {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql, gymId);
        zos.putNextEntry(new ZipEntry(filename));
        if (!rows.isEmpty()) {
            List<String> cols = List.copyOf(rows.get(0).keySet());
            zos.write((String.join(",", cols) + "\n").getBytes(StandardCharsets.UTF_8));
            for (Map<String, Object> row : rows) {
                String line = cols.stream()
                    .map(c -> csvEscape(row.get(c)))
                    .collect(java.util.stream.Collectors.joining(","));
                zos.write((line + "\n").getBytes(StandardCharsets.UTF_8));
            }
        }
        zos.closeEntry();
    }

    private String csvEscape(Object val) {
        if (val == null) return "";
        return "\"" + val.toString().replace("\"", "\"\"") + "\"";
    }

    private String formatLicenseCode(SaasSubscription sub) {
        if (sub == null || sub.getId() == null) {
            return null;
        }
        return "LIC-" + sub.getId().toString().substring(0, 8).toUpperCase(Locale.ROOT);
    }

    private String resolveLicenseStatus(Gym gym, SaasSubscription sub, OffsetDateTime now) {
        if (sub == null) {
            return "NONE";
        }
        if (!gym.isActive() || "SUSPENDED".equalsIgnoreCase(gym.getStatus()) || "SUSPENDED".equalsIgnoreCase(sub.getStatus())) {
            return "SUSPENDED";
        }
        if ("TRIAL".equalsIgnoreCase(sub.getStatus())) {
            return (sub.getTrialEndsAt() != null && sub.getTrialEndsAt().isBefore(now)) ? "EXPIRED" : "TRIAL";
        }
        if (sub.getCurrentPeriodEnd() != null && sub.getCurrentPeriodEnd().isBefore(now)) {
            return "EXPIRED";
        }
        return sub.getStatus();
    }

    private String normalizeSlug(String slug) {
        if (slug == null || slug.isBlank()) {
            throw new BusinessException("Slug obbligatorio");
        }
        String normalized = slug.trim().toLowerCase(Locale.ROOT);
        if (!normalized.matches("^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$")) {
            throw new BusinessException("Slug non valido (usa 3-63 caratteri a-z, 0-9, trattino)");
        }
        return normalized;
    }

    private void audit(UUID platformAdminId, Gym targetGym, String action, Map<String, Object> metadata) {
        PlatformAdmin admin = platformAdminId != null
            ? platformAdminRepository.findById(platformAdminId).orElse(null)
            : null;
        platformAuditLogRepository.save(PlatformAuditLog.builder()
            .platformAdmin(admin)
            .targetGym(targetGym)
            .action(action)
            .metadata(metadata)
            .build());
    }
}
