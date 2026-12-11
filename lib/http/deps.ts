import 'server-only';
import * as repo from '@/lib/data/repo';
import { deleteSession } from '@/lib/agents/managed';
import { handleMessage } from '@/lib/chat/handleMessage';
import { serviceClient } from '@/lib/supabase/server';
import { requireUser } from './auth';
import type { ApiDeps } from './handlers';

export const apiDeps: ApiDeps = {
  requireUser,
  serviceClient,
  repo,
  deleteSession,
  handleMessage: (input, emit) => handleMessage(input, emit),
};
