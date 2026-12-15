import { atlasQuerySchema } from '@/engineering/atlas';
import { atlas } from '@/server/energy/atlas';
import { privateJson, problem } from '@/server/http';

export async function GET(request: Request) {
  try {
    const params = Object.fromEntries(new URL(request.url).searchParams);
    return privateJson(await atlas(atlasQuerySchema.parse(params), request.signal));
  } catch (error) {
    return problem(error);
  }
}
