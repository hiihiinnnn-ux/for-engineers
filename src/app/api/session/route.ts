import { currentSession } from '@/server/auth/session';
import { privateJson, problem } from '@/server/http';

export async function GET() {
  try {
    const session = await currentSession();
    return privateJson({
      name: session?.user.name ?? null,
      authenticated: Boolean(session),
      localAllowed: process.env.NODE_ENV === 'development' && process.env.FE_LOCAL_SESSION === '1',
      mock: process.env.NODE_ENV !== 'production' && process.env.FE_MOCK_AI === '1',
    });
  } catch (error) {
    return problem(error);
  }
}
