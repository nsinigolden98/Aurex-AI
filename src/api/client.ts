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
 * The backend issues a csrf_token cookie AND returns the same token in the
 * JSON response. Because the frontend and API are on different domains,
 * frontend JavaScript cannot read the API-domain cookie; use the JSON token
 * for the required X-CSRF-Token double-submit header instead.
 */
let csrfInFlight: Promise<string> | null = null;
let csrfToken: string | null = null;

const PUBLIC_AUTH_PATHS = new Set([
  '/api/v1/auth/signup/',
  '/api/v1/auth/login/',
  '/api/v1/auth/confirm-otp/',
  '/api/v1/auth/resend-otp/',
  '/api/v1/auth/forgot-password/',
  '/api/v1/auth/reset-password/',
  '/api/v1/auth/google/',
]);

export async function ensureCsrf(): Promise<string> {
  if (!API_BASE) {
    throw new ApiError('API is not configured. Set VITE_API_BASE to the backend URL.', 0);
  }

  if (csrfToken) return csrfToken;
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
      throw new ApiError('Unable to reach the backend while preparing the CSRF token.', 0);
    }

    const payload = await readPayload(response);
    if (!response.ok) {
      throw new ApiError(getMessage(payload, response.status), response.status, payload);
    }

    const token =
      typeof payload === 'object' && payload !== null &&
      'csrf_token' in payload && typeof (payload as { csrf_token?: unknown }).csrf_token === 'string'
        ? (payload as { csrf_token: string }).csrf_token
        : '';

    if (!token) {
      throw new ApiError('The backend CSRF response did not include the expected csrf_token value.', response.status, payload);
    }

    csrfToken = token;
    return token;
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
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const isPublicAuthRequest = PUBLIC_AUTH_PATHS.has(normalizedPath.split('?')[0]);

  // Public authentication endpoints are explicitly exempted by the backend.
  // All other state-changing requests must send the matching double-submit token.
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  const hasBody = init.body !== undefined && init.body !== null;
  if (hasBody && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (isUnsafeMethod && !isPublicAuthRequest) {
    headers.set('X-CSRF-Token', await ensureCsrf());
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
  let payload = await readPayload(response);

  // If the server reports the specific CSRF mismatch, obtain a fresh cookie/token
  // pair and retry once. Do not retry unrelated permission-denied responses.
  const csrfRejected =
    response.status === 403 && typeof payload === 'object' && payload !== null &&
    'message' in payload && (payload as { message?: unknown }).message === 'Invalid or missing CSRF token';

  if (isUnsafeMethod && !isPublicAuthRequest && csrfRejected) {
    csrfToken = null;
    headers.set('X-CSRF-Token', await ensureCsrf());
    response = await send();
    payload = await readPayload(response);
  }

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
