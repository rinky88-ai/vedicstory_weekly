import "./globals.css";

export const metadata = {
  title: "Vedic Story Weekly",
  description: "A kid-friendly weekly Sanatan Dharma story reader",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
