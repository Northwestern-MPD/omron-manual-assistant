import type { SupabaseClient } from '@supabase/supabase-js';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export interface SignedInUser {
  db: SupabaseClient;
  user: { id: string; email?: string; name?: string };
}

/** The signed-in patient and a database client that acts as them (row-level security applies). */
export async function requireUser(): Promise<SignedInUser> {
  const { userClient } = await import('@/lib/supabase/server');
  const db = await userClient();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new HttpError(401, 'Please sign in.');
  const meta = (data.user.user_metadata ?? {}) as { full_name?: string; name?: string };
  return { db, user: { id: data.user.id, email: data.user.email, name: meta.full_name ?? meta.name } };
}
