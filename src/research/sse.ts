export type SSEEvent = { event: string; data: string };

export async function* readEvents(stream: ReadableStream<Uint8Array>, signal?: AbortSignal): AsyncGenerator<SSEEvent> {
  let pending = '', lines: string[] = [], event = 'message', complete = false, length = 0;
  const decoder = new TextDecoder();
  const reader = stream.getReader();
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener('abort', abort, { once: true });

  function* consume(final = false): Generator<SSEEvent> {
    while (pending.length) {
      const index = pending.search(/[\r\n]/);
      if (index === -1 || (!final && index === pending.length - 1 && pending[index] === '\r')) break;
      const line = pending.slice(0, index);
      pending = pending.slice(index + (pending.slice(index, index + 2) === '\r\n' ? 2 : 1));
      if (!line) {
        if (lines.length) yield { event, data: lines.join('\n') };
        lines = []; event = 'message'; length = 0;
      } else if (!line.startsWith(':')) {
        const split = line.indexOf(':');
        const key = split < 0 ? line : line.slice(0, split);
        const val = split < 0 ? '' : line.slice(split + 1).replace(/^ /, '');
        if (key === 'event') event = val;
        if (key === 'data') {
          length += val.length + 1;
          if (length > 400_000) throw new Error('SSE event too large');
          lines.push(val);
        }
      }
    }
    if (pending.length > 400_000) throw new Error('SSE line too large');
  }

  try {
    if (signal?.aborted) return;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      pending += decoder.decode(chunk.value, { stream: true });
      yield* consume();
    }
    pending += decoder.decode();
    yield* consume(true);
    complete = true;
  } finally {
    signal?.removeEventListener('abort', abort);
    if (!complete) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
