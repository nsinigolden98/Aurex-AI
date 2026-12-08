/** Shared, cookie-authenticated client for the documented Aurex backend API. */
const configuredBase = import.meta.env.VITE_API_BASE as string | undefined;
export const API_BASE = configuredBase?.replace(/\/+$/, '') ?? '';

const CSRF_COOKIE_NAME = (import.meta.env.VITE_CSRF_COOKIE_NAME as string | undefined) || 'csrf_token';
const CSRF_HEADER_NAME = (import.meta.env.VITE_CSRF_HEADER_NAME as string | undefined) || 'X-CSRFToken';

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
  if (status === 403) return 'The backend rejected this request. Verify the CSRF token, account permissions and resource ownership.';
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

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${encodeURIComponent(name)}=`;
  const entry = document.cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  if (!entry) return null;
  try { return decodeURIComponent(entry.slice(prefix.length)); } catch { return entry.slice(prefix.length); }
}

let csrfInFlight: Promise<void> | null = null;
let csrfTokenFromBackend: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;

/**
 * Request a CSRF cookie from the backend. A cookie issued by a different
 * registrable domain (for example Render when the UI is on Vercel) is not
 * readable through document.cookie. The browser will still attach it when
 * credentials/CORS/cookie attributes permit. If it is readable, send the
 * configured double-submit header as well.
 *
 * For cross-site deployments that require a header, the backend must expose
 * a CSRF token to this origin (for example in a JSON field or an exposed
 * response header). OpenAPI currently documents only { message }, so this
 * client deliberately does not fabricate a token.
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
    const bodyToken = typeof payload === 'object' && payload !== null && 'csrf_token' in payload &&
      typeof (payload as { csrf_token?: unknown }).csrf_token === 'string'
      ? (payload as { csrf_token: string }).csrf_token : null;
    csrfTokenFromBackend = bodyToken || response.headers.get(CSRF_HEADER_NAME) || csrfTokenFromBackend;
  })().finally(() => { csrfInFlight = null; });

  return csrfInFlight;
}

function normalizedUrl(path: string): string {
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

function isRefreshExempt(path: string): boolean {
  return /\/api\/v1\/auth\/(login|signup|confirm-otp|resend-otp|forgot-password|reset-password|google|logout|refresh)\/?(?:\?|$)/.test(path);
}

async function refreshSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      await ensureCsrf();
      const headers = new Headers({ Accept: 'application/json' });
      const csrfToken = readCookie(CSRF_COOKIE_NAME) || csrfTokenFromBackend;
      if (csrfToken) headers.set(CSRF_HEADER_NAME, csrfToken);
      const response = await fetch(normalizedUrl('/api/v1/auth/refresh/'), {
        method: 'POST', credentials: 'include', headers, cache: 'no-store',
      });
      return response.ok;
    } catch {
      return false;
    }
  })().finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

async function performRequest(path: string, init: RequestInit, retrying: boolean): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  const hasBody = init.body !== undefined && init.body !== null;
  if (hasBody && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const csrfToken = readCookie(CSRF_COOKIE_NAME) || csrfTokenFromBackend;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken && !headers.has(CSRF_HEADER_NAME)) {
    headers.set(CSRF_HEADER_NAME, csrfToken);
  }

  let response: Response;
  try {
    response = await fetch(normalizedUrl(path), { ...init, method, headers, credentials: 'include' });
  } catch {
    throw new ApiError('Unable to reach the backend. Check your connection and backend availability.', 0);
  }

  if (response.status === 401 && !retrying && !isRefreshExempt(path)) {
    const refreshed = await refreshSession();
    if (refreshed) return performRequest(path, init, true);
  }
  return response;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_BASE) throw new ApiError('API is not configured. Set VITE_API_BASE to the backend URL.', 0);
  const method = (init.method ?? 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) await ensureCsrf();

  const response = await performRequest(path, init, false);
  const payload = await readPayload(response);
  if (!response.ok) {
    const message = response.status === 403
      ? `${getMessage(payload, response.status)} If this persists on cross-domain hosting, the backend must provide a frontend-readable CSRF token/header or implement a compatible cookie-only CSRF strategy.`
      : getMessage(payload, response.status);
    throw new ApiError(message, response.status, payload);
  }
  return payload as T;
}

/** The documented notification socket authenticates with the access_token cookie. */
export function notificationsWebSocketUrl(): string {
  if (!API_BASE) throw new ApiError('API is not configured. Set VITE_API_BASE to the backend URL.', 0);
  const url = new URL('/api/v1/notifications/ws/', API_BASE);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}
