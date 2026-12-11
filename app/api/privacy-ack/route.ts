import { apiDeps } from '@/lib/http/deps';
import { getPrivacyStatus, postPrivacyAck } from '@/lib/http/handlers';

export function GET() {
  return getPrivacyStatus(apiDeps);
}

export function POST() {
  return postPrivacyAck(apiDeps);
}
