import { apiDeps } from '@/lib/http/deps';
import { deleteHistory, listHistory } from '@/lib/http/handlers';


export function GET() {
  return listHistory(apiDeps);
}

export function DELETE() {
  return deleteHistory(apiDeps);
}
