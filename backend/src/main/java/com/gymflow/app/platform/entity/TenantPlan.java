package com.gymflow.app.platform.entity;

import com.gymflow.app.shared.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "tenant_plans")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TenantPlan extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, length = 50)
    private String code;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "monthly_price", precision = 10, scale = 2)
    private BigDecimal monthlyPrice;

    @Column(name = "annual_price", precision = 10, scale = 2)
    private BigDecimal annualPrice;

    @Column(name = "max_active_members")
    private Integer maxActiveMembers;

    @Column(name = "max_staff_users")
    private Integer maxStaffUsers;

    @Column(name = "max_storage_mb")
    private Integer maxStorageMb;

    @Column(name = "max_bridges")
    private Integer maxBridges;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> features;

    @Column(nullable = false)
    @Builder.Default
    private boolean active = true;
}
