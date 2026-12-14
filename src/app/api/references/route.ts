import { z } from 'zod';
import { papers } from '@/server/research/providers';
import { privateJson, problem } from '@/server/http';

export async function GET(request: Request) {
  try {
    const query = z.string().trim().min(3).max(160).parse(new URL(request.url).searchParams.get('q'));
    return privateJson({ papers: await papers(query, request.signal) });
  } catch (error) {
    return problem(error);
  }
}
