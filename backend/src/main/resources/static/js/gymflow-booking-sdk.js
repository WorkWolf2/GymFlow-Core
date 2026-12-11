/**
 * GymFlow Public Booking SDK (headless, zero-dependency)
 *
 * Allows external custom booking pages to query gym info, slot availability,
 * and submit public reservations to a GymFlow-Core instance.
 *
 * Usage via <script src="https://<your-gymflow-host>/js/gymflow-booking-sdk.js"></script>:
 *   const gf = new GymFlowBooking({ baseUrl: 'https://<your-gymflow-host>' });
 *   const gym = await gf.getGymInfo();
 *   const availability = await gf.getAvailability('2026-12-10');
 *   const reservation = await gf.createReservation({
 *     fullName: 'Mario Rossi',
 *     phone: '+39 333 1234567',
 *     email: 'mario@example.com',
 *     reservationDate: '2026-12-10',
 *     timeSlot: '18:00',
 *     notes: 'Prima prova'
 *   });
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    const exported = factory();
    root.GymFlowBooking = exported.GymFlowBooking;
    root.GymFlowBookingError = exported.GymFlowBookingError;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BASE_PATH = '/api/public/reservations';

  /**
   * Error raised by GymFlowBooking on validation, business, rate-limit, or network failures.
   */
  class GymFlowBookingError extends Error {
    /**
     * @param {string} message
     * @param {{ status?: number, type?: string|null, detail?: string|null, fields?: Object<string, string>|null }} [meta]
     */
    constructor(message, meta = {}) {
      super(message);
      this.name = 'GymFlowBookingError';
      this.status = meta.status ?? 0;
      this.type = meta.type ?? null;
      this.detail = meta.detail ?? message;
      this.fields = meta.fields ?? null;
    }
  }

  /**
   * Format a Date or YYYY-MM-DD string into YYYY-MM-DD.
   * @param {Date|string|null|undefined} value
   * @returns {string|null}
   */
  function normalizeDate(value) {
    if (value == null || value === '') return null;
    if (value instanceof Date) {
      if (Number.isNaN(value.getTime())) return null;
      const y = value.getFullYear();
      const m = String(value.getMonth() + 1).padStart(2, '0');
      const d = String(value.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    const str = String(value).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(str) ? str : null;
  }

  function trimOrNull(value) {
    if (value == null) return null;
    const str = String(value).trim();
    return str.length > 0 ? str : null;
  }

  class GymFlowBooking {
    /**
     * @param {{ baseUrl?: string, gymId?: string|null, fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
     */
    constructor(options = {}) {
      const rawBase = typeof options.baseUrl === 'string' ? options.baseUrl.trim() : '';
      this.baseUrl = rawBase.replace(/\/+$/, '');
      this.gymId = options.gymId ? String(options.gymId).trim() : null;
      this.timeoutMs = typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 15000;
      this._fetch = options.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
      if (!this._fetch) {
        throw new Error('Fetch API is not available in this environment.');
      }
    }

    /**
     * Fetch public gym metadata and GDPR texts.
     * @param {string|null} [gymId]
     * @returns {Promise<Object>}
     */
    async getGymInfo(gymId = this.gymId) {
      const qs = this._buildQuery({ gymId });
      return this._request(`${BASE_PATH}/gym${qs}`, { method: 'GET' });
    }

    /**
     * Fetch slot availability for a given date (defaults to today on the server).
     * @param {Date|string|null} [date]
     * @param {string|null} [gymId]
     * @returns {Promise<Object>}
     */
    async getAvailability(date = null, gymId = this.gymId) {
      let normalizedDate = null;
      if (date != null && date !== '') {
        normalizedDate = normalizeDate(date);
        if (!normalizedDate) {
          throw new GymFlowBookingError('Data non valida. Usa il formato YYYY-MM-DD.', {
            status: 400,
            type: '/errors/validation',
            fields: { date: 'Formato data atteso: YYYY-MM-DD' }
          });
        }
      }
      const qs = this._buildQuery({ date: normalizedDate, gymId });
      return this._request(`${BASE_PATH}/availability${qs}`, { method: 'GET' });
    }

    /**
     * Create a public reservation.
     * @param {{
     *   fullName: string,
     *   phone: string,
     *   email?: string|null,
     *   reservationDate: Date|string,
     *   timeSlot: string,
     *   notes?: string|null,
     *   gymId?: string|null
     * }} payload
     * @returns {Promise<Object>}
     */
    async createReservation(payload) {
      if (!payload || typeof payload !== 'object') {
        throw new GymFlowBookingError('Payload prenotazione mancante.', {
          status: 400,
          type: '/errors/validation'
        });
      }

      const fullName = trimOrNull(payload.fullName);
      const phone = trimOrNull(payload.phone);
      const reservationDate = normalizeDate(payload.reservationDate);
      const timeSlot = trimOrNull(payload.timeSlot);
      const email = trimOrNull(payload.email);
      const notes = trimOrNull(payload.notes);
      const gymId = trimOrNull(payload.gymId) || this.gymId;

      const fields = {};
      if (!fullName || fullName.length < 2 || fullName.length > 150) {
        fields.fullName = 'Nome e cognome obbligatori (2-150 caratteri)';
      }
      if (!phone || phone.length < 5 || phone.length > 50) {
        fields.phone = 'Numero di telefono obbligatorio (5-50 caratteri)';
      }
      if (!reservationDate) {
        fields.reservationDate = 'Data prenotazione obbligatoria (YYYY-MM-DD)';
      }
      if (!timeSlot) {
        fields.timeSlot = 'Fascia oraria obbligatoria';
      }

      if (Object.keys(fields).length > 0) {
        throw new GymFlowBookingError('Controlla i campi obbligatori della prenotazione.', {
          status: 400,
          type: '/errors/validation',
          fields
        });
      }

      const body = {
        fullName,
        phone,
        reservationDate,
        timeSlot
      };
      if (email !== null) body.email = email;
      if (notes !== null) body.notes = notes;
      if (gymId !== null) body.gymId = gymId;

      return this._request(BASE_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    }

    _buildQuery(params) {
      const search = new URLSearchParams();
      for (const [key, val] of Object.entries(params)) {
        if (val != null && val !== '') {
          search.set(key, String(val));
        }
      }
      const str = search.toString();
      return str ? `?${str}` : '';
    }

    async _request(path, options) {
      const url = `${this.baseUrl}${path}`;
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : null;

      try {
        const res = await this._fetch(url, {
          ...options,
          headers: {
            Accept: 'application/json',
            ...(options.headers || {})
          },
          signal: controller ? controller.signal : undefined
        });

        const contentType = res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '';
        const isJson = contentType.includes('application/json') || contentType.includes('application/problem+json');
        const data = isJson ? await res.json().catch(() => null) : await res.text().catch(() => null);

        if (!res.ok) {
          if (res.status === 429) {
            throw new GymFlowBookingError('Troppe richieste. Riprova tra qualche istante.', {
              status: 429,
              type: '/errors/rate-limit',
              detail: (data && data.detail) || 'Troppe richieste. Riprova tra qualche istante.'
            });
          }
          const detail = (data && typeof data === 'object' && (data.detail || data.message))
            || (typeof data === 'string' && data.trim())
            || `Errore HTTP ${res.status}`;
          throw new GymFlowBookingError(detail, {
            status: res.status,
            type: data && typeof data === 'object' ? (data.type || null) : null,
            detail,
            fields: data && typeof data === 'object' ? (data.fields || null) : null
          });
        }

        return data;
      } catch (err) {
        if (err instanceof GymFlowBookingError) throw err;
        if (err && err.name === 'AbortError') {
          throw new GymFlowBookingError('Timeout nella comunicazione con il gestionale.', {
            status: 0,
            type: '/errors/timeout'
          });
        }
        throw new GymFlowBookingError('Impossibile contattare il gestionale. Verifica connessione o CORS.', {
          status: 0,
          type: '/errors/network',
          detail: err && err.message ? err.message : null
        });
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  }

  return { GymFlowBooking, GymFlowBookingError };
}));
