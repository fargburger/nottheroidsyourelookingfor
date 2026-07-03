import './globals.css';

export const metadata = {
  title: 'ASTEROIDS',
  description: 'An Atari-style Asteroids clone.'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}