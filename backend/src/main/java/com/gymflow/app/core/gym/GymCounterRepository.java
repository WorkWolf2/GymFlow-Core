package com.gymflow.app.core.gym;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface GymCounterRepository extends JpaRepository<GymCounter, GymCounterId> {
}
