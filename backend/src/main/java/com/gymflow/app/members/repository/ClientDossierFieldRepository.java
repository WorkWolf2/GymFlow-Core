package com.gymflow.app.members.repository;
import com.gymflow.app.members.entity.ClientDossierField;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface ClientDossierFieldRepository extends JpaRepository<ClientDossierField, UUID> {
 List<ClientDossierField> findByUserIdAndDeletedAtIsNullOrderByCreatedAtAsc(UUID userId);
 Optional<ClientDossierField> findByIdAndUserGymIdAndDeletedAtIsNull(UUID id, UUID gymId);
}
