import { deleteSession } from '@/lib/agents/managed';
import * as repo from '@/lib/data/repo';
import { sweepSessions } from '@/lib/http/sweep';
import { serviceClient } from '@/lib/supabase/server';

export function POST(req: Request) {
  return sweepSessions(req, { secret: process.env.SWEEP_SECRET, serviceClient, repo, deleteSession });
}
