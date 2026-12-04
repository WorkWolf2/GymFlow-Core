package com.gymflow.app.core.gym;

import lombok.*;

import java.io.Serializable;
import java.util.UUID;

@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode
public class GymCounterId implements Serializable {
    private UUID gymId;
    private String counterKey;
}
