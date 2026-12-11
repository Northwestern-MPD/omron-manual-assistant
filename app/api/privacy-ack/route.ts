import { apiDeps } from '@/lib/http/deps';
import { postPrivacyAck } from '@/lib/http/handlers';


export function POST() {
  return postPrivacyAck(apiDeps);
}
