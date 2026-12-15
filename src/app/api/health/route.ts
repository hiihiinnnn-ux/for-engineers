import { privateJson } from '@/server/http';

// Liveness only. No database credentials, user data, configuration or model usage.
export function GET() {
  return privateJson({ status: 'ok', service: 'for-engineers' });
}
