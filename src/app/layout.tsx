import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0a0a1a",
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://darfinwatch.pages.dev'),
  title: "DarfinWatch — P2P Watch Party Cinema",
  description: "Nonton bareng teman via P2P. Capture screen player film, sync playback real-time, live chat, emoji reaksi, soundboard, dan achievement. Gratis, tanpa upload ke server.",
  keywords: "watch party, P2P, WebRTC, nonton bareng, streaming, watch together, screen share",
  openGraph: {
    title: "DarfinWatch — P2P Watch Party Cinema",
    description: "Nonton bareng teman via P2P. Max 10 orang, gratis, privat, zero server upload.",
    type: "website",
    images: [{ url: "/logo.jpg", width: 1024, height: 1024, alt: "DarfinWatch Logo" }],
  },
  icons: {
    icon: [
      { url: "/logo.svg", type: "image/svg+xml" },
      { url: "/logo.jpg", type: "image/jpeg" },
    ],
    apple: "/logo.jpg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet" />
      </head>
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
