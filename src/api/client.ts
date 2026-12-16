/** Shared API client for the documented Aurex AI backend endpoints. */
import { getAccessToken, getRefreshToken, saveTokens } from './tokens';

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
  if (typeof payload === 'object' && payload !== null && 'message' in payload &&
      typeof (payload as { message?: unknown }).message === 'string') {
    return (payload as { message: string }).message;
  }
  if (status === 401) return 'Your session is not authenticated or has expired.';
  if (status === 403) return 'The backend rejected this request. Check your account permissions and CSRF configuration.';
  return `Request failed (${status}).`;
}

async function readPayload(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try { return await response.json(); } catch { return null; }
  }
  try { return await response.text(); } catch { return null; }
}

let csrfInFlight: Promise<void> | null = null;
let refreshInFlight: Promise<boolean> | null = null;

/**
 * The documented CSRF endpoint issues a cookie and returns { message }.
 * The browser handles the cookie; this client does not expect a csrf_token
 * JSON field. Authentication cookies are readable only in the temporary
 * cross-origin compatibility mode and are sent explicitly as headers.
 */
export async function ensureCsrf(): Promise<void> {
  if (!API_BASE) throw new ApiError('API is not configured. Set VITE_API_BASE to the backend URL.', 0);
  if (csrfInFlight) return csrfInFlight;
  csrfInFlight = (async () => {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}/api/v1/auth/csrf/`, {
        method: 'GET', credentials: 'include', cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
    } catch {
      throw new ApiError('Unable to reach the backend while preparing the CSRF cookie.', 0);
    }
    const payload = await readPayload(response);
    if (!response.ok) throw new ApiError(getMessage(payload, response.status), response.status, payload);
  })().finally(() => { csrfInFlight = null; });
  return csrfInFlight;
}

const AUTH_PATHS = new Set([
  '/api/v1/auth/login/', '/api/v1/auth/signup/', '/api/v1/auth/confirm-otp/',
  '/api/v1/auth/resend-otp/', '/api/v1/auth/forgot-password/',
  '/api/v1/auth/reset-password/', '/api/v1/auth/google/',
  '/api/v1/auth/refresh/', '/api/v1/auth/logout/',
]);

// These backend auth endpoints are public and CSRF-exempt. Calling
// /auth/csrf/ before them is unnecessary and makes login depend on an
// extra network round trip that can fail independently.
const CSRF_EXEMPT_PATHS = new Set([
  '/api/v1/auth/login/', '/api/v1/auth/signup/', '/api/v1/auth/confirm-otp/',
  '/api/v1/auth/resend-otp/', '/api/v1/auth/forgot-password/',
  '/api/v1/auth/reset-password/', '/api/v1/auth/google/',
]);

async function refreshSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const refreshToken = getRefreshToken();
      const headers = new Headers({ Accept: 'application/json' });
      if (refreshToken) headers.set('X-Refresh-Token', refreshToken);
      const accessToken = getAccessToken();
      if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
      const response = await fetch(`${API_BASE}/api/v1/auth/refresh/`, {
        method: 'POST', credentials: 'include', headers,
      });
      if (response.ok) {
        const payload = await readPayload(response);
        if (payload && typeof payload === 'object') {
          const data = payload as { access_token?: string; refresh_token?: string };
          saveTokens(data.access_token, data.refresh_token);
        }
      }
      return response.ok;
    } catch { return false; }
  })().finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_BASE) throw new ApiError('API is not configured. Set VITE_API_BASE to the backend URL.', 0);
  const method = (init.method ?? 'GET').toUpperCase();
  const isUnsafeMethod = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const authPath = AUTH_PATHS.has(normalizedPath.split('?')[0]);
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (!headers.has('Authorization')) {
    const accessToken = getAccessToken();
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (init.body !== undefined && init.body !== null && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  // Obtain the CSRF cookie before protected state-changing calls. Public auth
  // endpoints are exempt on the backend and must not depend on this request.
  if (
    isUnsafeMethod &&
    normalizedPath !== '/api/v1/auth/csrf/' &&
    !CSRF_EXEMPT_PATHS.has(normalizedPath.split('?')[0]) &&
    !headers.has('Authorization')
  ) {
    await ensureCsrf();
  }

  const send = async (): Promise<Response> => {
    try {
      return await fetch(`${API_BASE}${normalizedPath}`, {
        ...init, method, headers, credentials: 'include',
      });
    } catch {
      throw new ApiError('Unable to reach the backend. Check your connection and backend availability.', 0);
    }
  };

  let response = await send();
  if (response.status === 401 && !authPath) {
    if (await refreshSession()) response = await send();
  }
  const payload = await readPayload(response);
  if (!response.ok) throw new ApiError(getMessage(payload, response.status), response.status, payload);
  return payload as T;
}

/** Build the documented cookie-authenticated notifications WebSocket URL. */
export function notificationsWebSocketUrl(): string {
  if (!API_BASE) throw new ApiError('API is not configured. Set VITE_API_BASE to the backend URL.', 0);
  const url = new URL('/api/v1/notifications/ws/', API_BASE);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const accessToken = getAccessToken();
  if (accessToken) url.searchParams.set('access_token', accessToken);
  return url.toString();
}
