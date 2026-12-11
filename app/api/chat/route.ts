import { apiDeps } from '@/lib/http/deps';
import { postChat } from '@/lib/http/handlers';

export const maxDuration = 120;

export function POST(req: Request) {
  return postChat(req, apiDeps);
}
