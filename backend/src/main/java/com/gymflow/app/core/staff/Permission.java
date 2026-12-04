package com.gymflow.app.core.staff;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "permissions")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Permission {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 100)
    private String name;

    @Column(name = "module", nullable = false, length = 50)
    @Builder.Default
    private String module = "GENERAL";

    @Column(name = "label", length = 100)
    private String label;

    @Column(name = "description", length = 255)
    private String description;

    @Column(name = "scope", nullable = false, length = 20)
    @Builder.Default
    private String scope = "TENANT";
}
