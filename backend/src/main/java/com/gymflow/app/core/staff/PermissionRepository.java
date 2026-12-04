package com.gymflow.app.core.staff;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface PermissionRepository extends JpaRepository<Permission, Long> {
    List<Permission> findAllByOrderByModuleAscIdAsc();
    List<Permission> findByScopeOrderByModuleAscIdAsc(String scope);
    List<Permission> findByNameIn(Collection<String> names);
}
