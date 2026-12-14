import type { Metadata } from 'next';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/noto-sans-arabic';
import 'katex/dist/katex.min.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'For Engineers — Engineering Beyond Limits',
  description: 'An immersive engineering workspace for scientific research, renewable energy simulation, interactive laboratories, and intelligent engineering workflows.',
  applicationName: 'For Engineers',
  icons: { icon: '/mark.svg' },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl" suppressHydrationWarning><body>{children}</body></html>;
}
