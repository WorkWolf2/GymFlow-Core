export interface ApiErrorPayload {
  message?: string;
  error?: string;
  code?: string;
  status?: number;
  errors?: Record<string, string>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly fieldErrors?: Record<string, string>;

  constructor(status: number, message: string, code?: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export interface HttpClientConfig {
  refreshEndpoint?: string;
  csrfCookieName?: string;
  csrfHeaderName?: string;
  onUnauthorized?: () => void;
}

const DEFAULT_CONFIG: Required<HttpClientConfig> = {
  refreshEndpoint: '/api/auth/refresh',
  csrfCookieName: 'XSRF-TOKEN',
  csrfHeaderName: 'X-XSRF-TOKEN',
  onUnauthorized: () => {
    if (window.location.pathname !== '/login') {
      window.location.assign('/login');
    }
  },
};

function readCookie(name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

class HttpClient {
  private config: Required<HttpClientConfig> = { ...DEFAULT_CONFIG };
  private refreshPromise: Promise<boolean> | null = null;

  configure(config: HttpClientConfig): void {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  private async tryRefresh(): Promise<boolean> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      try {
        const res = await fetch(this.config.refreshEndpoint, {
          method: 'POST',
          credentials: 'include',
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  async requestRaw(url: string, init: RequestInit = {}, retried = false): Promise<Response> {
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = new Headers(init.headers);

    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      const csrf = readCookie(this.config.csrfCookieName);
      if (csrf && !headers.has(this.config.csrfHeaderName)) {
        headers.set(this.config.csrfHeaderName, csrf);
      }
    }

    if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await fetch(url, {
      ...init,
      method,
      headers,
      credentials: 'include',
    });

    if (
      response.status === 401 &&
      !retried &&
      !url.includes(this.config.refreshEndpoint) &&
      !url.includes('/api/auth/login')
    ) {
      const refreshed = await this.tryRefresh();
      if (refreshed) {
        return this.requestRaw(url, init, true);
      }
      this.config.onUnauthorized();
    }

    return response;
  }

  private async parseResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      let payload: ApiErrorPayload = {};
      try {
        payload = (await response.json()) as ApiErrorPayload;
      } catch {
        // non-JSON error body
      }
      const message = payload.message || payload.error || `Errore HTTP ${response.status}`;
      throw new ApiError(response.status, message, payload.code, payload.errors);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    if (!text) {
      return undefined as T;
    }
    return JSON.parse(text) as T;
  }

  async get<T>(url: string, init?: RequestInit): Promise<T> {
    const res = await this.requestRaw(url, { ...init, method: 'GET' });
    return this.parseResponse<T>(res);
  }

  async post<T>(url: string, body?: unknown, init?: RequestInit): Promise<T> {
    const res = await this.requestRaw(url, {
      ...init,
      method: 'POST',
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
    return this.parseResponse<T>(res);
  }

  async put<T>(url: string, body?: unknown, init?: RequestInit): Promise<T> {
    const res = await this.requestRaw(url, {
      ...init,
      method: 'PUT',
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
    return this.parseResponse<T>(res);
  }

  async patch<T>(url: string, body?: unknown, init?: RequestInit): Promise<T> {
    const res = await this.requestRaw(url, {
      ...init,
      method: 'PATCH',
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
    return this.parseResponse<T>(res);
  }

  async del<T = void>(url: string, init?: RequestInit): Promise<T> {
    const res = await this.requestRaw(url, { ...init, method: 'DELETE' });
    return this.parseResponse<T>(res);
  }

  async blob(url: string, init?: RequestInit): Promise<Blob> {
    const res = await this.requestRaw(url, { ...init, method: init?.method ?? 'GET' });
    if (!res.ok) {
      throw new ApiError(res.status, `Download fallito (${res.status})`);
    }
    return res.blob();
  }
}

export const httpClient = new HttpClient();
