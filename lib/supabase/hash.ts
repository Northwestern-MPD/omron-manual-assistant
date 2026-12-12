/** Reads the result an emailed sign-in link brings back in the address (after the #). */
export type AuthHashResult =
  | { ok: true; accessToken: string; refreshToken: string }
  | { ok: false; reason: 'expired' | 'missing' };

export function parseAuthHash(hash: string): AuthHashResult {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) return { ok: true, accessToken, refreshToken };
  if (params.get('error_code') === 'otp_expired' || params.get('error')) return { ok: false, reason: 'expired' };
  return { ok: false, reason: 'missing' };
}
