package com.gymflow.app.members.repository;
import com.gymflow.app.members.entity.ClientDossierNote;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface ClientDossierNoteRepository extends JpaRepository<ClientDossierNote, UUID> {
 List<ClientDossierNote> findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId);
 Optional<ClientDossierNote> findByIdAndUserGymIdAndDeletedAtIsNull(UUID id, UUID gymId);
}
