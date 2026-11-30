package com.gymflow.app.members.repository;
import com.gymflow.app.members.entity.ClientDossierDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface ClientDossierDocumentRepository extends JpaRepository<ClientDossierDocument, UUID> {
 List<ClientDossierDocument> findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId);
 Optional<ClientDossierDocument> findByIdAndUserGymIdAndDeletedAtIsNull(UUID id, UUID gymId);
}
