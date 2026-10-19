/**
 * The gym slug of the last successful sign-in, so staff on a shared front-desk
 * device don't retype it. Not sensitive (it is part of the gym's public URLs).
 */
const STORAGE_KEY = 'fitora.lastTenantSlug';

export function readRememberedSlug(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function rememberSlug(slug: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, slug);
  } catch {
    // storage unavailable — the field just starts empty next time
  }
}

/** `?platform=1` switches the auth screens to platform-admin mode (no gym slug). */
export const PLATFORM_PARAM = 'platform';
