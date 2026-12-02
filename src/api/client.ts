/** Shared API client for the documented Aurex backend endpoints. */
const configuredBase = import.meta.env.VITE_API_BASE as string | undefined;
export const API_BASE = configuredBase?.replace(/\/+$/, '') ?? '';

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

function getMessage(payload: unknown, status: number): string {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'message' in payload &&
    typeof (payload as { message?: unknown }).message === 'string'
  ) {
    return (payload as { message: string }).message;
  }

  if (status === 401) return 'Your session is not authenticated or has expired.';
  if (status === 403) return 'The backend rejected this request. Check your session and CSRF configuration.';
  return `Request failed (${status}).`;
}

async function readPayload(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  try {
    return await response.text();
  } catch {
    return null;
  }
}

/**
 * The OpenAPI contract documents this endpoint as issuing a CSRF cookie.
 * The browser must manage that cookie; frontend JavaScript cannot read a
 * cookie scoped to the separate Render API hostname. Do not guess or send
 * undocumented CSRF header names here.
 */
let csrfInFlight: Promise<void> | null = null;

export async function ensureCsrf(): Promise<void> {
  if (!API_BASE) {
    throw new ApiError('API is not configured. Set VITE_API_BASE to the backend URL.', 0);
  }

  if (csrfInFlight) return csrfInFlight;

  csrfInFlight = (async () => {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}/api/v1/auth/csrf/`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
    } catch {
      throw new ApiError('Unable to reach the backend while preparing the security token.', 0);
    }

    const payload = await readPayload(response);
    if (!response.ok) {
      throw new ApiError(getMessage(payload, response.status), response.status, payload);
    }
  })().finally(() => {
    csrfInFlight = null;
  });

  return csrfInFlight;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_BASE) {
    throw new ApiError('API is not configured. Set VITE_API_BASE to the backend URL.', 0);
  }

  const method = (init.method ?? 'GET').toUpperCase();
  const isUnsafeMethod = !['GET', 'HEAD', 'OPTIONS'].includes(method);

  // Centralize CSRF preparation so every documented POST/PATCH/PUT/DELETE
  // request (including notifications and support) follows the same flow.
  if (isUnsafeMethod) await ensureCsrf();

  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  const hasBody = init.body !== undefined && init.body !== null;
  if (hasBody && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${normalizedPath}`, {
      ...init,
      method,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError('Unable to reach the backend. Check your connection and backend availability.', 0);
  }

  const payload = await readPayload(response);
  if (!response.ok) {
    throw new ApiError(getMessage(payload, response.status), response.status, payload);
  }

  return payload as T;
}


/**
 * Build the documented notifications WebSocket URL. The backend OpenAPI
 * contract exposes GET /api/v1/notifications/ws/ and authenticates the
 * WebSocket connection with the access_token cookie.
 */
export function notificationsWebSocketUrl(): string {
  if (!API_BASE) {
    throw new ApiError('API is not configured. Set VITE_API_BASE to the backend URL.', 0);
  }

  const url = new URL('/api/v1/notifications/ws/', API_BASE);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}
