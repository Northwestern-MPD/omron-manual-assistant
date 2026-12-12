/**
 * All database access. User-facing calls take a user-scoped client so row-level
 * security applies; only the sweep and failure counter use the service client.
 * Only redacted text ever passes through here.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { TriageLevel } from '@/lib/safety/levels';

type Db = SupabaseClient;

function check<T>(res: { data: T; error: unknown }): T {
  if (res.error) {
    const message = (res.error as { message?: string }).message ?? 'database error';
    throw new Error(`db: ${message}`);
  }
  return res.data;
}

export async function getProfile(db: Db): Promise<{ privacyAckAt: string | null }> {
  const row = check(await db.from('profiles').select('privacy_ack_at').maybeSingle()) as { privacy_ack_at: string | null } | null;
  return { privacyAckAt: row?.privacy_ack_at ?? null };
}

export async function acknowledgePrivacy(db: Db, userId: string): Promise<void> {
  check(await db.from('profiles').upsert({ user_id: userId, privacy_ack_at: new Date().toISOString() }));
}

export async function createConversation(db: Db, userId: string, titleRedacted: string): Promise<{ id: string }> {
  const row = check(
    await db.from('conversations').insert({ user_id: userId, title_redacted: titleRedacted }).select('id').single(),
  ) as { id: string };
  return { id: row.id };
}

export async function getConversation(
  db: Db,
  id: string,
): Promise<{ id: string; managedSessionId: string | null; lastActiveAt: string } | null> {
  const row = check(
    await db.from('conversations').select('id, managed_session_id, last_active_at').eq('id', id).maybeSingle(),
  ) as { id: string; managed_session_id: string | null; last_active_at: string } | null;
  return row ? { id: row.id, managedSessionId: row.managed_session_id, lastActiveAt: row.last_active_at } : null;
}

export async function setSessionId(db: Db, conversationId: string, sessionId: string | null): Promise<void> {
  check(await db.from('conversations').update({ managed_session_id: sessionId }).eq('id', conversationId));
}

export async function touchConversation(db: Db, conversationId: string): Promise<void> {
  check(await db.from('conversations').update({ last_active_at: new Date().toISOString() }).eq('id', conversationId));
}

export async function saveTurn(
  db: Db,
  conversationId: string,
  turn: { user: string; assistant: string; level: TriageLevel },
): Promise<void> {
  check(
    await db.rpc('save_turn', {
      p_conversation_id: conversationId,
      p_user_text: turn.user,
      p_assistant_text: turn.assistant,
      p_level: turn.level,
    }),
  );
}

export async function listConversations(db: Db): Promise<{ id: string; titleRedacted: string; lastActiveAt: string }[]> {
  const rows = (check(
    await db.from('conversations').select('id, title_redacted, last_active_at').order('last_active_at', { ascending: false }),
  ) ?? []) as { id: string; title_redacted: string; last_active_at: string }[];
  return rows.map((r) => ({ id: r.id, titleRedacted: r.title_redacted, lastActiveAt: r.last_active_at }));
}

export async function listMessages(
  db: Db,
  conversationId: string,
): Promise<{ role: 'user' | 'assistant'; content: string; level: TriageLevel | null; createdAt: string }[]> {
  const rows = (check(
    await db
      .from('messages')
      .select('role, content_redacted, triage_level, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true }),
  ) ?? []) as { role: 'user' | 'assistant'; content_redacted: string; triage_level: TriageLevel | null; created_at: string }[];
  return rows.map((r) => ({ role: r.role, content: r.content_redacted, level: r.triage_level, createdAt: r.created_at }));
}

export async function listLiveSessionIds(db: Db): Promise<string[]> {
  const rows = (check(
    await db.from('conversations').select('managed_session_id').not('managed_session_id', 'is', null),
  ) ?? []) as { managed_session_id: string }[];
  return rows.map((r) => r.managed_session_id);
}

export async function listLiveSessions(db: Db): Promise<{ conversationId: string; sessionId: string }[]> {
  const rows = (check(
    await db.from('conversations').select('id, managed_session_id').not('managed_session_id', 'is', null),
  ) ?? []) as { id: string; managed_session_id: string }[];
  return rows.map((r) => ({ conversationId: r.id, sessionId: r.managed_session_id }));
}

export async function setTitle(db: Db, conversationId: string, titleRedacted: string): Promise<void> {
  check(await db.from('conversations').update({ title_redacted: titleRedacted }).eq('id', conversationId));
}

export async function tryLock(db: Db, conversationId: string, seconds: number): Promise<boolean> {
  const locked = check(
    await db.rpc('try_lock_conversation', { p_conversation_id: conversationId, p_seconds: seconds }),
  ) as boolean | null;
  return locked === true;
}

export async function unlock(db: Db, conversationId: string): Promise<void> {
  check(await db.from('conversations').update({ locked_until: null }).eq('id', conversationId));
}

/** Deletes conversations only; messages go with them by cascade. */
export async function deleteAllHistory(db: Db, userId: string): Promise<void> {
  check(await db.from('conversations').delete().eq('user_id', userId));
}

export async function recordRedactionFailure(
  service: Db,
  stage: 'redactor_missing' | 'redactor_error' | 'scrub_reject',
): Promise<void> {
  check(await service.from('redaction_failures').insert({ stage }));
}

/** A session whose deletion failed after its conversation was deleted; the sweep retries it. */
export async function recordOrphanSession(service: Db, sessionId: string): Promise<void> {
  check(await service.from('orphan_sessions').upsert({ session_id: sessionId }));
}

export async function listOrphanSessions(service: Db): Promise<string[]> {
  const rows = (check(await service.from('orphan_sessions').select('session_id')) ?? []) as { session_id: string }[];
  return rows.map((r) => r.session_id);
}

export async function removeOrphanSession(service: Db, sessionId: string): Promise<void> {
  check(await service.from('orphan_sessions').delete().eq('session_id', sessionId));
}

export async function listIdleSessions(
  service: Db,
  olderThanMinutes: number,
): Promise<{ conversationId: string; sessionId: string }[]> {
  const cutoff = new Date(Date.now() - olderThanMinutes * 60_000).toISOString();
  const rows = (check(
    await service
      .from('conversations')
      .select('id, managed_session_id')
      .not('managed_session_id', 'is', null)
      .lt('last_active_at', cutoff)
      // Never sweep a session that is answering right now.
      .or(`locked_until.is.null,locked_until.lt.${new Date().toISOString()}`),
  ) ?? []) as { id: string; managed_session_id: string }[];
  return rows.map((r) => ({ conversationId: r.id, sessionId: r.managed_session_id }));
}
