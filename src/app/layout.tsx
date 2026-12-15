import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/noto-sans-arabic';
import 'katex/dist/katex.min.css';
import './globals.css';
import '../styles/portrait.css';
import '../styles/atlas.css';
import '../styles/signature-controls.css';
import '../styles/guided-tour.css';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#060910' };

export const metadata: Metadata = {
  title: 'For Engineers — Engineering',
  description: 'An immersive engineering workspace for scientific research, renewable energy simulation, interactive laboratories, and intelligent engineering workflows.',
  applicationName: 'For Engineers',
  icons: { icon: '/mark.svg' },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const language = (await cookies()).get('fe_language')?.value === 'en' ? 'en' : 'ar';
  return <html lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'} suppressHydrationWarning><body>{children}</body></html>;
}
