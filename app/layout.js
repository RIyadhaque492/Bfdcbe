import './globals.css';

export const metadata = { title: 'BFDC Accounting', description: 'Bangladesh Fisheries Development Corporation - Accounting System' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
