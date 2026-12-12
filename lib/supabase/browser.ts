import { createBrowserClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** The signed-in session, kept in cookies the server can read. URLs are read explicitly on /auth/callback. */
export function browserClient() {
  return createBrowserClient(url(), key(), { auth: { detectSessionInUrl: false } });
}

/**
 * Sends the sign-in email. The link carries the sign-in itself, so it works in whichever
 * browser opens it (patients often request it in one app and open the email in another).
 */
export function sendSignInLink(email: string, redirectTo: string) {
  const mailer = createClient(url(), key(), {
    auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return mailer.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
}
