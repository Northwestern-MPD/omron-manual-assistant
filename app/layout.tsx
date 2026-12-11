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
      <body className="min-h-full flex flex-col antialiased">{children}</body>
    </html>
  );
}
