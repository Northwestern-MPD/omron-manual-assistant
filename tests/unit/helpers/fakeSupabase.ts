/**
 * A tiny stand-in for SupabaseClient that records every query it receives.
 * Each query resolves to the next queued result for its table/rpc (or { data: null, error: null }).
 */
export interface RecordedCall {
  target: string; // table name or `rpc:<fn>`
  ops: [string, ...unknown[]][];
}

export function fakeSupabase(results: Record<string, { data?: unknown; error?: unknown }[]> = {}) {
  const calls: RecordedCall[] = [];
  const next = (target: string) => results[target]?.shift() ?? { data: null, error: null };

  function builder(target: string) {
    const call: RecordedCall = { target, ops: [] };
    calls.push(call);
    const result = next(target);
    const b: Record<string, unknown> = {};
    for (const op of ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'neq', 'is', 'not', 'or', 'lt', 'lte', 'gt', 'order', 'limit', 'maybeSingle', 'single']) {
      b[op] = (...args: unknown[]) => {
        call.ops.push([op, ...args]);
        return b;
      };
    }
    b.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve({ data: result.data ?? null, error: result.error ?? null }).then(resolve, reject);
    return b;
  }

  const client = {
    from: (table: string) => builder(table),
    rpc: (fn: string, args: unknown) => {
      const b = builder(`rpc:${fn}`);
      (calls[calls.length - 1].ops as unknown[]).push(['args', args]);
      return b;
    },
  };
  return { client: client as unknown as import('@supabase/supabase-js').SupabaseClient, calls };
}

export function opsOf(call: RecordedCall, name: string) {
  return call.ops.filter((o) => o[0] === name).map((o) => o.slice(1));
}
