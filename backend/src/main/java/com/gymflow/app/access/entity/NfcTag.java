package com.gymflow.app.access.entity;

import com.minegolem.backend.domain.entity.BaseEntity;
import com.gymflow.app.members.entity.User;
import com.gymflow.app.core.gym.Gym;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "nfc_tags")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NfcTag extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "gym_id", nullable = false)
    private Gym gym;

    @Column(name = "tag_uid", unique = true, nullable = false)
    private String tagUid;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @Column(name = "assigned_at")
    private LocalDateTime assignedAt;

    @Column(nullable = false)
    @Builder.Default
    private boolean active = true;
}
