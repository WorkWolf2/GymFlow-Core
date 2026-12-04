# GDPR & Protezione dei Dati Personali — GymFlow-Core

Questo documento descrive come **GymFlow-Core** gestisce il trattamento, la conservazione, l'esportazione e la cancellazione sicura dei dati personali in conformità al **Regolamento (UE) 2016/679 (GDPR)**.

---

## 1. Architettura Multi-Tenant e Isolamento dei Dati

- Ogni palestra (ASD / SSD / centro sportivo) opera come **tenant isolato** identificato da `gym_id`.
- Tutte le query e le mutazioni autenticate ricavano `gym_id` dal contesto di sicurezza del server (`StaffUserDetails.getGymId()`), impedendo l'accesso incrociato tra palestre diverse.
- Le operazioni sensibili vengono registrate nella tabella `audit_logs` con `gym_id`, attore, azione, entità e timestamp.

---

## 2. Categorie di Dati Trattati

Per i soci (`users`) e le attività correlate:

| Categoria | Dati trattati | Base giuridica |
| :--- | :--- | :--- |
| **Anagrafica socio** | Nome, cognome, email, telefono, codice fiscale, data/luogo di nascita, indirizzo, eventuale genitore/tutore | Esecuzione del contratto / tesseramento (Art. 6.1.b) |
| **Documenti e media** | Foto profilo, fronte/retro documento d'identità, firma digitale, certificati medici (`medical_certificates`) | Obbligo legale / tutela sanitaria sportiva (Art. 6.1.c, Art. 9.2.h) |
| **Abbonamenti e accessi** | Iscrizioni (`subscriptions`), log ingressi/NFC (`access_logs`, `nfc_tags`), prenotazioni (`reservations`) | Esecuzione del contratto (Art. 6.1.b) |
| **Dati fiscali e pagamenti** | Pagamenti (`payments`) e ricevute (`receipts`) | Obbligo legale / fiscale (Art. 6.1.c) |

I file binari (foto, documenti, certificati medici, ricevute PDF) sono archiviati su **MinIO** (storage compatibile S3) oppure su disco locale con accesso protetto da controllo tenant e URL firmati HMAC.

---

## 3. Diritto di Accesso e Portabilità (Art. 15 e Art. 20 GDPR)

È disponibile l'endpoint dedicato per l'esportazione completa dei dati di un socio:

```http
GET /api/users/{id}/export
```

- **Autorizzazione**: richiede ruolo `ADMIN` o permesso `USER_READ`, con verifica rigorosa di appartenenza al `gym_id` autenticato.
- **Formato**: archivio `ZIP` (`application/zip`, `member-export-{clientCode}.zip`) contenente:
  - `member-data.json`: profilo anagrafico, abbonamenti, pagamenti, ricevute, certificati medici, log di accesso, prenotazioni e tag NFC associati.
  - `files/`: tutti i file personali disponibili su MinIO/storage locale (avatar, documenti di identità, firma, certificati medici, PDF delle ricevute).
- **Audit**: ogni esportazione registra un evento `USER_DATA_EXPORTED` in `audit_logs`.
- **Soci anonimizzati**: se il socio è già stato anonimizzato (`anonymized_at != null`), l'esportazione viene rifiutata.

---

## 4. Cancellazione Sicura e Anonimizzazione Automatica (Art. 17 GDPR)

GymFlow-Core implementa un processo in **due fasi** per rispettare sia il diritto all'oblio sia gli obblighi di conservazione fiscale italiani:

1. **Soft Delete (`deleted_at`)**:
   - L'eliminazione di un socio da interfaccia o API imposta `deleted_at` e disattiva l'account (`active = false`), senza rimuovere immediatamente i record storici.
2. **Anonimizzazione Schedulata (`GdprAnonymizationService`)**:
   - Un job `@Scheduled` (default ogni giorno alle `04:00`, configurabile via `gdpr.anonymization.cron`) cerca i soci con `deleted_at` anteriore alla soglia di retention configurata (`gdprRetentionDays` nelle Impostazioni della palestra, minimo 30 giorni, default `365`).
   - Per ogni socio idoneo viene eseguita un'anonimizzazione irreversibile in transazione:
     - **Sovrascrittura PII su `users`**: `first_name = "DELETED"`, `last_name = "DELETED_<id>"`, `email = "DELETED_<id>"`, `fiscal_code = "DELETED_<id>"`; azzeramento di telefono, data/luogo di nascita, sesso, indirizzo, dati genitore, note e riferimenti ai file.
     - **Rimozione file da MinIO/storage**: cancellazione fisica di avatar, documenti fronte/retro, firma e file dei certificati medici.
     - **Disattivazione credenziali fisiche**: rimozione associazione e disattivazione dei `nfc_tags`; pulizia di eventuali dati ospite/note nelle `reservations`.
     - **Tracciamento**: impostazione di `anonymized_at` e registrazione evento `USER_ANONYMIZED` in `audit_logs`.

### Eccezione di Legge: Integrità Fiscale (`payments` e `receipts`)
Ai sensi della normativa fiscale vigente (conservazione decennale delle scritture contabili e ricevute ASD/SSD), le righe in `payments` e `receipts` **non vengono eliminate** durante l'anonimizzazione del socio, mantenendo il collegamento tramite `client_code` anonimo e ID interno senza esporre dati personali identificativi nel profilo socio.

---

## 5. Configurazione da Impostazioni e Variabili d'Ambiente

Dalla pagina **Impostazioni → Termini & GDPR** l'amministratore può configurare per la propria palestra:
- **Email DPO / Contatto Privacy** (`gdprDpoEmail`)
- **Giorni di retention prima dell'anonimizzazione** (`gdprRetentionDays`, minimo 30)
- **Termini di Servizio** (`gdprTermsText`)
- **Informativa Privacy & GDPR** (`gdprPrivacyPolicy`)

Variabili d'ambiente di sistema (`application.properties`):
- `GDPR_ANONYMIZATION_ENABLED` (default `true`)
- `GDPR_ANONYMIZATION_CRON` (default `0 0 4 * * *`)
- `GDPR_RETENTION_DAYS` (default `365`, usato se non impostato nelle impostazioni palestra)
