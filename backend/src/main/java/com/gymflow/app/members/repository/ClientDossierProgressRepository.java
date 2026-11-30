package com.gymflow.app.members.repository;
import com.gymflow.app.members.entity.ClientDossierProgress;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface ClientDossierProgressRepository extends JpaRepository<ClientDossierProgress, UUID> {
 List<ClientDossierProgress> findByUserIdAndDeletedAtIsNullOrderByRecordedDateDescCreatedAtDesc(UUID userId);
 Optional<ClientDossierProgress> findByIdAndUserGymIdAndDeletedAtIsNull(UUID id, UUID gymId);
}
