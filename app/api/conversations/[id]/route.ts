import type { NextRequest } from 'next/server';
import { apiDeps } from '@/lib/http/deps';
import { getConversationMessages } from '@/lib/http/handlers';


export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return getConversationMessages(id, apiDeps);
}
