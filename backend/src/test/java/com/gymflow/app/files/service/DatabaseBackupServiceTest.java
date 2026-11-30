package com.gymflow.app.files.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.autoconfigure.jdbc.DataSourceProperties;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class DatabaseBackupServiceTest {

    @TempDir
    Path tempDir;

    @Test
    void resolvePgDumpExecutableReturnsEmptyForMissingExplicitPath() {
        DatabaseBackupService service = new DatabaseBackupService(new DataSourceProperties());
        ReflectionTestUtils.setField(service, "pgDumpCommand", tempDir.resolve("missing-pg_dump").toString());

        assertTrue(service.resolvePgDumpExecutable().isEmpty());
    }

    @Test
    void resolvePgDumpExecutableFindsExistingExplicitFile() throws IOException {
        Path fakeExecutable = tempDir.resolve("pg_dump");
        Files.writeString(fakeExecutable, "stub");

        DatabaseBackupService service = new DatabaseBackupService(new DataSourceProperties());
        ReflectionTestUtils.setField(service, "pgDumpCommand", fakeExecutable.toString());

        assertEquals(fakeExecutable.toString(), service.resolvePgDumpExecutable().orElseThrow());
    }

    @Test
    void getBackupStatusListsDbFilesOnly() throws IOException {
        Files.writeString(tempDir.resolve("database-20261130-120000.db"), "dump");
        Files.writeString(tempDir.resolve("ignore.txt"), "note");

        DatabaseBackupService service = new DatabaseBackupService(new DataSourceProperties());
        ReflectionTestUtils.setField(service, "enabled", true);
        ReflectionTestUtils.setField(service, "backupDirectory", tempDir.toString());
        ReflectionTestUtils.setField(service, "maxFiles", 10);

        Map<String, Object> status = service.getBackupStatus();
        assertEquals(1, status.get("count"));
    }
}
