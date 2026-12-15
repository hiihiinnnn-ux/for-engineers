import { HttpError } from '@/server/http';
import { CrossrefProvider, ResearchProviderError, type Paper as MetadataPaper } from '@core/research-intelligence';

function paper(item: MetadataPaper) {
  return {
    ...item, journal: item.journal ?? '', abstract: item.abstract || null,
    source: 'Crossref', evidence: item.abstract ? 'bibliographic_metadata_and_deposited_abstract' : 'bibliographic_metadata',
  };
}

async function fromCrossref<T>(signal: AbortSignal, run: (provider: CrossrefProvider) => Promise<T>) {
  try {
    return await run(new CrossrefProvider(fetch, process.env.CROSSREF_CONTACT, signal));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error instanceof ResearchProviderError && error.status === 429) {
      throw new HttpError(429, 'provider_unavailable', error.retryAfter && /^\d+$/.test(error.retryAfter) ? error.retryAfter : undefined);
    }
    throw new HttpError(503, 'provider_unavailable');
  }
}

export async function papers(query: string, signal: AbortSignal) {
  return fromCrossref(signal, async provider => (await provider.search(query, 6)).map(paper));
}

export async function paperByDoi(doi: string, signal: AbortSignal) {
  return fromCrossref(signal, async provider => {
    const result = await provider.lookup(doi);
    if (!result) throw new HttpError(404, 'reference_not_found');
    return paper(result);
  });
}

export type Paper = ReturnType<typeof paper>;
