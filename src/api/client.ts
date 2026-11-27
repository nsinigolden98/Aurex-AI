/** Shared API client for documented Aurex backend endpoints. */
const configuredBase = import.meta.env.VITE_API_BASE as string | undefined;
export const API_BASE = configuredBase?.replace(/\\/+$/, '') ?? '';

function readCookie(...names: string[]): string | undefined {
  for (const name of names) {
    const found = document.cookie.split('; ').find((item) => item.startsWith(`${name}=`));
    if (found) return decodeURIComponent(found.slice(name.length + 1));
  }
  return undefined;
}

export class ApiError extends Error {
  status: number;
  payload: unknown;
  constructor(message: string, status: number, payload?: unknown) {
    super(message); this.name = 'ApiError'; this.status = status; this.payload = payload;
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_BASE) throw new ApiError('API is not configured. Set VITE_API_BASE in Vercel and local environment.', 0);
  const headers = new Headers(init.headers);
  const hasBody = init.body !== undefined && init.body !== null;
  if (hasBody && typeof init.body === 'string' && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const method = (init.method ?? 'GET').toUpperCase();

  // The deployed backend issues a cookie named csrf_token. Send its value in
  // common CSRF header spellings until the backend's exact header is confirmed.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = readCookie('csrf_token', 'XSRF-TOKEN', 'csrftoken');
    if (csrf) {
      if (!headers.has('X-CSRF-Token')) headers.set('X-CSRF-Token', csrf);
      if (!headers.has('X-CSRFToken')) headers.set('X-CSRFToken', csrf);
      if (!headers.has('X-XSRF-TOKEN')) headers.set('X-XSRF-TOKEN', csrf);
    }
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${normalizedPath}`, { ...init, method, headers, credentials: 'include' });
  } catch {
    throw new ApiError('Unable to reach the backend. Check your connection and backend availability.', 0);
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
    const message = typeof payload === 'object' && payload !== null && 'message' in payload && typeof (payload as {message?:unknown}).message === 'string'
      ? (payload as {message:string}).message
      : response.status === 401 ? 'Your session is not authenticated or has expired.'
      : response.status === 403 ? 'You are not permitted to perform this action.'
      : `Request failed (${response.status}).`;
    throw new ApiError(message, response.status, payload);
  }
  return payload as T;
}

export async function ensureCsrf(): Promise<void> {
  // This endpoint sets the CSRF cookie; credentials ensure browser cookie handling.
  await apiRequest<{message:string}>('/api/v1/auth/csrf/', { method: 'GET' });
}
