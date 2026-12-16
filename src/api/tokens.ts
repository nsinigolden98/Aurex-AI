const ACCESS_KEY = 'aurex_access_token';
const REFRESH_KEY = 'aurex_refresh_token';

export function saveTokens(accessToken?: string | null, refreshToken?: string | null): void {
  try {
    if (accessToken) sessionStorage.setItem(ACCESS_KEY, accessToken);
    if (refreshToken) sessionStorage.setItem(REFRESH_KEY, refreshToken);
  } catch {
    // storage may be unavailable
  }
}

export function getAccessToken(): string | null {
  try { return sessionStorage.getItem(ACCESS_KEY); } catch { return null; }
}

export function getRefreshToken(): string | null {
  try { return sessionStorage.getItem(REFRESH_KEY); } catch { return null; }
}

export function clearTokens(): void {
  try {
    sessionStorage.removeItem(ACCESS_KEY);
    sessionStorage.removeItem(REFRESH_KEY);
  } catch {
    // storage may be unavailable
  }
}
