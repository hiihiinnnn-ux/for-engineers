import { atlas, coordinates } from '@/server/research/providers';
import { privateJson, problem, HttpError } from '@/server/http';
import { summarizeIrradiation } from '@/engineering/energy-data.mjs';

export async function GET(request: Request) {
  try {
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const data = await atlas(coordinates.parse(params), request.signal);
    // Preserve the original source records; summaries must never extrapolate gaps.
    try { return privateJson({ ...data, summary: summarizeIrradiation(data) }); }
    catch (error) { if (error instanceof RangeError) throw new HttpError(503, 'provider_unavailable'); throw error; }
  } catch (error) {
    return problem(error);
  }
}
