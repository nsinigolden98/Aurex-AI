/** Shared API client for the documented Aurex AI backend endpoints. */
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
  if (status === 403) return 'The backend rejected this request. Check your account permissions and security settings.';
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

/*
 * The documented CSRF endpoint issues a cookie and its response schema only
 * guarantees a message. Keep the cookie in the browser: never try to extract
 * or store authentication tokens in JavaScript. credentials:'include' sends
 * the cookies on subsequent API requests.
 */
let csrfInFlight: Promise<void> | null = null;
let refreshInFlight: Promise<boolean> | null = null;

const AUTH_PATHS = new Set([
  '/api/v1/auth/csrf/',
  '/api/v1/auth/signup/',
  '/api/v1/auth/login/',
  '/api/v1/auth/confirm-otp/',
  '/api/v1/auth/resend-otp/',
  '/api/v1/auth/forgot-password/',
  '/api/v1/auth/reset-password/',
  '/api/v1/auth/google/',
  '/api/v1/auth/logout/',
  '/api/v1/auth/refresh/',
]);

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
      throw new ApiError('Unable to reach the backend while preparing the security cookie.', 0);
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

async function refreshSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      await ensureCsrf();
      const response = await fetch(`${API_BASE}/api/v1/auth/refresh/`, {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      // The documented refresh response is a message; refreshed auth cookies
      // are managed by the browser and are not read by the frontend.
      await readPayload(response);
      return response.ok;
    } catch {
      return false;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_BASE) {
    throw new ApiError('API is not configured. Set VITE_API_BASE to the backend URL.', 0);
  }

  const method = (init.method ?? 'GET').toUpperCase();
  const isUnsafeMethod = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const endpoint = normalizedPath.split('?')[0];
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');

  if (init.body !== undefined && init.body !== null && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  // Ask the documented endpoint to issue/refresh the CSRF cookie before
  // state-changing requests. The browser attaches cookies automatically.
  if (isUnsafeMethod && endpoint !== '/api/v1/auth/csrf/') {
    await ensureCsrf();
  }

  const send = async (): Promise<Response> => {
    try {
      return await fetch(`${API_BASE}${normalizedPath}`, {
        ...init,
        method,
        headers,
        credentials: 'include',
      });
    } catch {
      throw new ApiError('Unable to reach the backend. Check your connection and backend availability.', 0);
    }
  };

  let response = await send();

  // Refresh once for expired authenticated sessions. Do not refresh public
  // auth calls or recurse on the refresh endpoint itself.
  if (
    response.status === 401 &&
    !AUTH_PATHS.has(endpoint) &&
    await refreshSession()
  ) {
    response = await send();
  }

  const payload = await readPayload(response);
  if (!response.ok) {
    throw new ApiError(getMessage(payload, response.status), response.status, payload);
  }

  return payload as T;
}

/** WebSocket authentication uses the browser's access_token cookie. */
export function notificationsWebSocketUrl(): string {
  if (!API_BASE) {
    throw new ApiError('API is not configured. Set VITE_API_BASE to the backend URL.', 0);
  }

  const url = new URL('/api/v1/notifications/ws/', API_BASE);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}
