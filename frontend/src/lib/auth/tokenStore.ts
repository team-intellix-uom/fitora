/**
 * In-memory access token holder.
 *
 * The access token is NEVER written to localStorage/sessionStorage (XSS exposure).
 * A page reload loses it; the session is restored through the refresh endpoint,
 * which relies on an httpOnly cookie set by the backend.
 */
let accessToken: string | null = null;

export const tokenStore = {
  get(): string | null {
    return accessToken;
  },
  set(token: string | null): void {
    accessToken = token;
  },
  clear(): void {
    accessToken = null;
  },
};
