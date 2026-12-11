import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { IDLE_MINUTES, sweepSessions, type SweepDeps } from '@/lib/http/sweep';

const service = {} as SupabaseClient;

function deps(over: { idle?: { conversationId: string; sessionId: string }[]; orphans?: string[]; fail?: string[] } = {}) {
  const d = {
    secret: 'shh',
    serviceClient: () => service,
    repo: {
      listIdleSessions: vi.fn(async () => over.idle ?? []),
      setSessionId: vi.fn(async () => {}),
      listOrphanSessions: vi.fn(async () => over.orphans ?? []),
      removeOrphanSession: vi.fn(async () => {}),
    },
    deleteSession: vi.fn(async (id: string) => {
      if (over.fail?.includes(id)) throw new Error('down');
    }),
  };
  return d as unknown as SweepDeps & { repo: typeof d.repo; deleteSession: typeof d.deleteSession };
}

const req = (secret?: string) =>
  new Request('http://x/api/internal/sweep-sessions', { method: 'POST', headers: secret ? { 'x-sweep-secret': secret } : {} });

describe('sweepSessions', () => {
  it.each([undefined, 'wrong'])('rejects a missing or wrong secret (%s)', async (secret) => {
    const d = deps({ idle: [{ conversationId: 'c1', sessionId: 's1' }] });
    const res = await sweepSessions(req(secret), d);
    expect(res.status).toBe(401);
    expect(d.deleteSession).not.toHaveBeenCalled();
  });

  it('deletes sessions idle for 30 minutes and clears them from their conversations', async () => {
    const d = deps({ idle: [{ conversationId: 'c1', sessionId: 's1' }, { conversationId: 'c2', sessionId: 's2' }] });
    const res = await sweepSessions(req('shh'), d);
    expect(IDLE_MINUTES).toBe(30);
    expect(d.repo.listIdleSessions).toHaveBeenCalledWith(service, 30);
    expect(d.repo.setSessionId).toHaveBeenCalledWith(service, 'c1', null);
    expect(d.repo.setSessionId).toHaveBeenCalledWith(service, 'c2', null);
    expect(await res.json()).toEqual({ deleted: 2, failed: 0 });
  });

  it('keeps a session it could not delete, so the next sweep tries again', async () => {
    const d = deps({ idle: [{ conversationId: 'c1', sessionId: 's1' }, { conversationId: 'c2', sessionId: 's2' }], fail: ['s2'] });
    const res = await sweepSessions(req('shh'), d);
    expect(d.repo.setSessionId).not.toHaveBeenCalledWith(service, 'c2', null);
    expect(await res.json()).toEqual({ deleted: 1, failed: 1 });
  });

  it('retries orphaned sessions left behind by deleted history', async () => {
    const d = deps({ orphans: ['o1', 'o2'], fail: ['o2'] });
    const res = await sweepSessions(req('shh'), d);
    expect(d.repo.removeOrphanSession).toHaveBeenCalledWith(service, 'o1');
    expect(d.repo.removeOrphanSession).not.toHaveBeenCalledWith(service, 'o2');
    expect(await res.json()).toEqual({ deleted: 1, failed: 1 });
  });
});
