import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Ask My Scale',
  description: 'Answers about your Omron BCM-500 scale, from its manual. Not affiliated with Omron. Not medical advice.',
};

export const viewport: Viewport = {
  themeColor: '#163d2d',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full flex flex-col antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xl focus:bg-sheet focus:px-4 focus:font-bold focus:text-ink focus:ring-2 focus:ring-shell"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
