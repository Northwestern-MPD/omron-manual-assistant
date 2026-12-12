import { describe, expect, it } from 'vitest';
import * as repo from '@/lib/data/repo';
import { fakeSupabase, opsOf } from '../helpers/fakeSupabase';

describe('repo', () => {
  it('getProfile reads privacy_ack_at', async () => {
    const { client, calls } = fakeSupabase({ profiles: [{ data: { privacy_ack_at: '2026-12-11T00:00:00Z' } }] });
    expect(await repo.getProfile(client)).toEqual({ privacyAckAt: '2026-12-11T00:00:00Z' });
    expect(calls[0].target).toBe('profiles');
  });

  it('getProfile returns null ack when no row', async () => {
    const { client } = fakeSupabase();
    expect(await repo.getProfile(client)).toEqual({ privacyAckAt: null });
  });

  it('acknowledgePrivacy sets privacy_ack_at on the profile', async () => {
    const { client, calls } = fakeSupabase();
    await repo.acknowledgePrivacy(client, 'user-1');
    expect(calls[0].target).toBe('profiles');
    const [row] = opsOf(calls[0], 'upsert')[0] as [Record<string, unknown>];
    expect(row.user_id).toBe('user-1');
    expect(typeof row.privacy_ack_at).toBe('string');
  });

  it('createConversation inserts a redacted title and returns the id', async () => {
    const { client, calls } = fakeSupabase({ conversations: [{ data: { id: 'c1' } }] });
    expect(await repo.createConversation(client, 'user-1', 'Pairing help')).toEqual({ id: 'c1' });
    expect(opsOf(calls[0], 'insert')[0][0]).toEqual({ user_id: 'user-1', title_redacted: 'Pairing help' });
  });

  it('getConversation maps columns and returns null when missing', async () => {
    const { client, calls } = fakeSupabase({
      conversations: [{ data: { id: 'c1', managed_session_id: 's1', last_active_at: 't' } }, { data: null }],
    });
    expect(await repo.getConversation(client, 'c1')).toEqual({ id: 'c1', managedSessionId: 's1', lastActiveAt: 't' });
    expect(opsOf(calls[0], 'eq')).toContainEqual(['id', 'c1']);
    expect(await repo.getConversation(client, 'nope')).toBeNull();
  });

  it('setSessionId updates managed_session_id for one conversation', async () => {
    const { client, calls } = fakeSupabase();
    await repo.setSessionId(client, 'c1', null);
    expect(opsOf(calls[0], 'update')[0][0]).toEqual({ managed_session_id: null });
    expect(opsOf(calls[0], 'eq')).toContainEqual(['id', 'c1']);
  });

  it('saveTurn calls save_turn with the redacted texts and level', async () => {
    const { client, calls } = fakeSupabase();
    await repo.saveTurn(client, 'c1', { user: 'u', assistant: 'a', level: 'urgent' });
    expect(calls[0].target).toBe('rpc:save_turn');
    expect(opsOf(calls[0], 'args')[0][0]).toEqual({
      p_conversation_id: 'c1',
      p_user_text: 'u',
      p_assistant_text: 'a',
      p_level: 'urgent',
    });
  });

  it('saveTurn throws when the database errors', async () => {
    const { client } = fakeSupabase({ 'rpc:save_turn': [{ error: { message: 'boom' } }] });
    await expect(repo.saveTurn(client, 'c1', { user: 'u', assistant: 'a', level: 'in_manual' })).rejects.toThrow();
  });

  it('listConversations orders by most recent', async () => {
    const { client, calls } = fakeSupabase({
      conversations: [{ data: [{ id: 'c1', title_redacted: 'T', last_active_at: 't' }] }],
    });
    expect(await repo.listConversations(client)).toEqual([{ id: 'c1', titleRedacted: 'T', lastActiveAt: 't' }]);
    expect(opsOf(calls[0], 'order')[0]).toEqual(['last_active_at', { ascending: false }]);
  });

  it('listMessages returns redacted messages oldest first', async () => {
    const { client, calls } = fakeSupabase({
      messages: [{ data: [{ role: 'user', content_redacted: 'q', triage_level: 'in_manual', created_at: 't' }] }],
    });
    expect(await repo.listMessages(client, 'c1')).toEqual([
      { role: 'user', content: 'q', level: 'in_manual', createdAt: 't' },
    ]);
    expect(opsOf(calls[0], 'eq')).toContainEqual(['conversation_id', 'c1']);
    expect(opsOf(calls[0], 'order')[0]).toEqual(['created_at', { ascending: true }]);
  });

  it('listLiveSessionIds returns only non-null session ids', async () => {
    const { client, calls } = fakeSupabase({
      conversations: [{ data: [{ managed_session_id: 's1' }, { managed_session_id: 's2' }] }],
    });
    expect(await repo.listLiveSessionIds(client)).toEqual(['s1', 's2']);
    expect(opsOf(calls[0], 'not')[0]).toEqual(['managed_session_id', 'is', null]);
  });

  it('listLiveSessions returns conversation and session ids together', async () => {
    const { client, calls } = fakeSupabase({
      conversations: [{ data: [{ id: 'c1', managed_session_id: 's1' }] }],
    });
    expect(await repo.listLiveSessions(client)).toEqual([{ conversationId: 'c1', sessionId: 's1' }]);
    expect(opsOf(calls[0], 'not')[0]).toEqual(['managed_session_id', 'is', null]);
  });

  it('setTitle stores a redacted title for one conversation', async () => {
    const { client, calls } = fakeSupabase();
    await repo.setTitle(client, 'c1', 'Pairing help');
    expect(opsOf(calls[0], 'update')[0][0]).toEqual({ title_redacted: 'Pairing help' });
    expect(opsOf(calls[0], 'eq')).toContainEqual(['id', 'c1']);
  });

  it('tryLock uses the atomic lock function', async () => {
    const { client, calls } = fakeSupabase({ 'rpc:try_lock_conversation': [{ data: false }] });
    expect(await repo.tryLock(client, 'c1', 120)).toBe(false);
    expect(opsOf(calls[0], 'args')[0][0]).toEqual({ p_conversation_id: 'c1', p_seconds: 120 });
  });

  it('unlock clears locked_until', async () => {
    const { client, calls } = fakeSupabase();
    await repo.unlock(client, 'c1');
    expect(opsOf(calls[0], 'update')[0][0]).toEqual({ locked_until: null });
  });

  it('deleteAllHistory deletes the user\'s conversations only (messages cascade)', async () => {
    const { client, calls } = fakeSupabase();
    await repo.deleteAllHistory(client, 'user-1');
    expect(calls).toHaveLength(1);
    expect(calls[0].target).toBe('conversations');
    expect(opsOf(calls[0], 'delete')).toHaveLength(1);
    expect(opsOf(calls[0], 'eq')).toContainEqual(['user_id', 'user-1']);
  });

  it('recordRedactionFailure stores only the stage', async () => {
    const { client, calls } = fakeSupabase();
    await repo.recordRedactionFailure(client, 'scrub_reject');
    expect(opsOf(calls[0], 'insert')[0][0]).toEqual({ stage: 'scrub_reject' });
  });

  it('recordOrphanSession stores a session id for the sweep to delete', async () => {
    const { client, calls } = fakeSupabase();
    await repo.recordOrphanSession(client, 's9');
    expect(calls[0].target).toBe('orphan_sessions');
    expect(opsOf(calls[0], 'upsert')[0][0]).toEqual({ session_id: 's9' });
  });

  it('listOrphanSessions and removeOrphanSession manage the retry list', async () => {
    const { client, calls } = fakeSupabase({ orphan_sessions: [{ data: [{ session_id: 's9' }] }] });
    expect(await repo.listOrphanSessions(client)).toEqual(['s9']);
    await repo.removeOrphanSession(client, 's9');
    expect(opsOf(calls[1], 'delete')).toHaveLength(1);
    expect(opsOf(calls[1], 'eq')).toContainEqual(['session_id', 's9']);
  });

  it('listIdleSessions finds live sessions older than the cutoff', async () => {
    const { client, calls } = fakeSupabase({
      conversations: [{ data: [{ id: 'c1', managed_session_id: 's1' }] }],
    });
    expect(await repo.listIdleSessions(client, 30)).toEqual([{ conversationId: 'c1', sessionId: 's1' }]);
    expect(opsOf(calls[0], 'not')[0]).toEqual(['managed_session_id', 'is', null]);
    expect(opsOf(calls[0], 'lt')[0][0]).toBe('last_active_at');
    expect(opsOf(calls[0], 'or')[0][0]).toMatch(/locked_until\.is\.null/);
  });
});
