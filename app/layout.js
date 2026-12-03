export const metadata = {
  title: 'The Million Pixel Grid',
  description: 'Own a piece of internet history - 1,000,000 interactive pixels.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: 0, backgroundColor: '#0f172a', color: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>
        {children}
      </body>
    </html>
  );
}
