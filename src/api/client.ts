/** Shared API client for documented Aurex backend endpoints. */
const configuredBase = import.meta.env.VITE_API_BASE as string | undefined;
export const API_BASE = configuredBase?.replace(/\/+$/, '') ?? '';

function readCookie(...names: string[]): string | undefined {
  if (typeof document === 'undefined') return undefined;
  for (const name of names) {
    const found = document.cookie.split('; ').find((item) => item.startsWith(`${name}=`));
    if (found) {
      try { return decodeURIComponent(found.slice(name.length + 1)); }
      catch { return found.slice(name.length + 1); }
    }
  }
  return undefined;
}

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

function responseMessage(payload: unknown, status: number): string {
  if (typeof payload === 'object' && payload !== null && 'message' in payload &&
      typeof (payload as { message?: unknown }).message === 'string') {
    return (payload as { message: string }).message;
  }
  if (status === 400) return 'Some of the information provided is invalid. Please review it and try again.';
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'The server rejected this request. Your session or security token may need refreshing.';
  if (status === 404) return 'The requested item could not be found.';
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (status >= 500) return 'The server is temporarily unavailable. Please try again shortly.';
  return `Request failed (${status}).`;
}

async function requestCsrfCookie(): Promise<void> {
  if (!API_BASE) throw new ApiError('API is not configured. Set VITE_API_BASE in Vercel and your local environment.', 0);
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/v1/auth/csrf/`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
  } catch {
    throw new ApiError('Unable to reach the backend while refreshing the security token.', 0);
  }
  if (!response.ok) {
    let payload: unknown;
    try { payload = await response.json(); } catch { payload = undefined; }
    throw new ApiError(responseMessage(payload, response.status), response.status, payload);
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_BASE) throw new ApiError('API is not configured. Set VITE_API_BASE in Vercel and your local environment.', 0);
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  const hasBody = init.body !== undefined && init.body !== null;
  if (hasBody && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    // Refresh first so the header always corresponds to the most recently issued cookie.
    await requestCsrfCookie();
    const csrf = readCookie('csrf_token', 'XSRF-TOKEN', 'csrftoken');
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
      headers.set('X-CSRFToken', csrf);
      headers.set('X-XSRF-TOKEN', csrf);
    }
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
    throw new ApiError('Unable to reach Aurex AI services. Check your connection and try again.', 0);
  }

  const contentType = response.headers.get('content-type') ?? '';
  let payload: unknown;
  if (response.status !== 204) {
    if (contentType.includes('application/json')) {
      try { payload = await response.json(); } catch { payload = null; }
    } else {
      try { payload = await response.text(); } catch { payload = null; }
    }
  }
  if (!response.ok) {
    throw new ApiError(responseMessage(payload, response.status), response.status, payload);
  }
  return payload as T;
}

/** Explicit CSRF bootstrap retained for the existing authentication context. */
export async function ensureCsrf(): Promise<void> {
  await requestCsrfCookie();
}

/** Build the documented cookie-authenticated notifications WebSocket URL. */
export function notificationsWebSocketUrl(): string {
  if (!API_BASE) throw new ApiError('API is not configured. Set VITE_API_BASE in Vercel and your local environment.', 0);
  const url = new URL(`${API_BASE}/api/v1/notifications/ws/`);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}
