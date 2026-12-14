import { Workspace } from '@/ui/workspace';

export default async function Home({ searchParams }: { searchParams: Promise<{ view?: string; launch?: string }> }) {
  const query = await searchParams;
  return <Workspace initial={query.view} launchFailed={query.launch === 'reopen'} />;
}
