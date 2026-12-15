import { Workspace } from '@/ui/workspace';
import { cookies } from 'next/headers';

export default async function Home({ searchParams }: { searchParams: Promise<{ view?: string; launch?: string }> }) {
  const [query, preference] = await Promise.all([searchParams, cookies()]);
  const initialLanguage = preference.get('fe_language')?.value === 'en' ? 'en' : 'ar';
  return <Workspace initial={query.view} initialLanguage={initialLanguage} launchFailed={query.launch === 'reopen'} />;
}
