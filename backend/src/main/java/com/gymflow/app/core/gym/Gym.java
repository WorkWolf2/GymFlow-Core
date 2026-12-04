package com.gymflow.app.core.gym;
import com.gymflow.app.shared.entity.BaseEntity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "gyms")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Gym extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, unique = true, length = 63)
    private String slug;

    @Column(nullable = false, length = 30)
    @Builder.Default
    private String status = "ACTIVE";

    @Column(name = "custom_domain", unique = true)
    private String customDomain;

    @Column(name = "suspended_at")
    private OffsetDateTime suspendedAt;

    @Column(nullable = false, length = 2)
    @Builder.Default
    private String country = "IT";

    @Column(nullable = false, length = 50)
    @Builder.Default
    private String timezone = "Europe/Rome";

    private String address;
    private String phone;
    private String email;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> settings;

    @Column(nullable = false)
    @Builder.Default
    private boolean active = true;
}
