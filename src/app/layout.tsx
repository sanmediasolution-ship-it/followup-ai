import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeProvider, ToastProvider } from '@/components/ui';
import { Tracker } from '@/components/Tracker';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://followup-ai-san-media-solution.vercel.app'),
  title: { default: 'FollowUp AI — Never lose a customer because you forgot to follow up', template: '%s · FollowUp AI' },
  description: 'AI lead management and follow-up reminders for small businesses. Capture leads, never miss a follow-up, and close more customers.',
  icons: { icon: '/favicon.png', apple: '/icon-192.png' },
  openGraph: { title: 'FollowUp AI', description: 'Never lose a customer because you forgot to follow up.', images: ['/logo.png'] },
  manifest: '/manifest.webmanifest',
};
export const viewport: Viewport = { themeColor: '#EEEBFC', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <ToastProvider>
            <Tracker />
            {children}
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
