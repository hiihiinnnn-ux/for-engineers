import { atlas, coordinates } from '@/server/research/providers';
import { privateJson, problem } from '@/server/http';

export async function GET(request: Request) {
  try {
    const params = Object.fromEntries(new URL(request.url).searchParams);
    return privateJson(await atlas(coordinates.parse(params), request.signal));
  } catch (error) {
    return problem(error);
  }
}
