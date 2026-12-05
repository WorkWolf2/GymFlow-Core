package com.gymflow.app.shared.tenant;

import jakarta.persistence.EntityManagerFactory;
import org.springframework.jdbc.datasource.ConnectionHolder;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.stereotype.Component;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.UUID;

/**
 * Custom {@link JpaTransactionManager} that binds PostgreSQL transaction-local
 * Row-Level Security (RLS) session GUCs ({@code app.current_gym_id} and
 * {@code app.platform_scope}) on every transaction begin.
 */
@Component("transactionManager")
public class TenantRlsTransactionManager extends JpaTransactionManager {

    public TenantRlsTransactionManager(EntityManagerFactory entityManagerFactory, DataSource dataSource) {
        super(entityManagerFactory);
        setDataSource(dataSource);
    }

    @Override
    protected void doBegin(Object transaction, TransactionDefinition definition) {
        super.doBegin(transaction, definition);
        try {
            applyRlsSessionContext();
        } catch (RuntimeException | Error ex) {
            doCleanupAfterCompletion(transaction);
            throw ex;
        }
    }

    private void applyRlsSessionContext() {
        DataSource ds = getDataSource();
        if (ds == null) {
            return;
        }
        ConnectionHolder holder = (ConnectionHolder) TransactionSynchronizationManager.getResource(ds);
        if (holder == null) {
            return;
        }
        Connection conn = holder.getConnection();
        boolean platformScope = TenantContext.isPlatformScope();
        UUID gymId = TenantContext.getGymId();
        String gymIdStr = (!platformScope && gymId != null) ? gymId.toString() : "";
        String platformStr = String.valueOf(platformScope);

        try (PreparedStatement ps = conn.prepareStatement(
            "SELECT set_config('app.current_gym_id', ?, true), set_config('app.platform_scope', ?, true)"
        )) {
            ps.setString(1, gymIdStr);
            ps.setString(2, platformStr);
            ps.execute();
        } catch (SQLException ex) {
            throw new TransactionSystemException("Failed to bind PostgreSQL RLS tenant context", ex);
        }
    }
}
