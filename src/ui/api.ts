export async function json<T>(path: string, input?: unknown): Promise<T> {
  const response = await fetch(path, input === undefined ? { cache: 'no-store' } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error ?? 'service_unavailable');
  return payload;
}

export type Identity = { name: string | null; authenticated: boolean; localAllowed: boolean; mock: boolean };
export type Project = { id: string; name: string; createdAt: string; grid?: { design: unknown } | null };
export type Run = { id: string; model: string; createdAt: string; inputs: Record<string, number>; outputs: Record<string, number | null> };
export type WorkspaceData = { projects: Project[]; runs: Run[]; preference?: { language: 'ar' | 'en' } | null };
