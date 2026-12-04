package com.gymflow.app.access.entity;

import com.gymflow.app.core.gym.Gym;
import com.gymflow.app.shared.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "gym_devices")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GymDevice extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "gym_id", nullable = false)
    private Gym gym;

    @Column(name = "device_name", nullable = false, length = 100)
    private String deviceName;

    @Column(name = "device_type", nullable = false, length = 30)
    @Builder.Default
    private String deviceType = "BRIDGE_WS";

    @Column(name = "api_key_hash", nullable = false, unique = true)
    private String apiKeyHash;

    @Column(name = "api_key_prefix", length = 16)
    private String apiKeyPrefix;

    @Column(name = "last_seen_at")
    private OffsetDateTime lastSeenAt;

    @Column(nullable = false)
    @Builder.Default
    private boolean active = true;
}
