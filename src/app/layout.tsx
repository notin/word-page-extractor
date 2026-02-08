import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Word Page Extractor',
  description: 'Extract pages from Word documents into new files',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
