import { describe, expect, it } from 'vitest';
import { parseAuthHash } from '@/lib/supabase/hash';

describe('parseAuthHash', () => {
  it('reads the sign-in tokens the email link brings back', () => {
    expect(parseAuthHash('#access_token=aaa&expires_in=3600&refresh_token=rrr&token_type=bearer&type=magiclink')).toEqual({
      ok: true,
      accessToken: 'aaa',
      refreshToken: 'rrr',
    });
  });

  it('explains an expired or already-used link in plain words', () => {
    const r = parseAuthHash('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
    expect(r).toEqual({ ok: false, reason: 'expired' });
  });

  it('treats anything else as a failed link', () => {
    expect(parseAuthHash('')).toEqual({ ok: false, reason: 'missing' });
    expect(parseAuthHash('#access_token=only')).toEqual({ ok: false, reason: 'missing' });
  });
});
