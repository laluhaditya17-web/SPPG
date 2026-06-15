import './globals.css';

export const metadata = {
  title: 'Lapor Pak! - Pelaporan Kendala Lapangan',
  description: 'Aplikasi pelaporan kendala lapangan terpadu.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
