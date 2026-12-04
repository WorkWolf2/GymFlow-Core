package com.gymflow.app.core.gym;

import jakarta.persistence.*;
import lombok.*;

import java.util.UUID;

@Entity
@Table(name = "gym_counters")
@IdClass(GymCounterId.class)
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GymCounter {

    @Id
    @Column(name = "gym_id", nullable = false)
    private UUID gymId;

    @Id
    @Column(name = "counter_key", nullable = false, length = 50)
    private String counterKey;

    @Column(name = "last_value", nullable = false)
    @Builder.Default
    private long lastValue = 0L;
}
