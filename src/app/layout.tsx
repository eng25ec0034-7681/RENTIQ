import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./theme.css";
import { BottomNav } from "@/components/BottomNav";
import { TopNav } from "@/components/top-nav";
import Splash from "@/components/splash";
import { PartnerOfferProvider } from "@/components/PartnerOfferProvider";

export const metadata: Metadata = {
  title: "RENTIT - Rent Smart. Spend Less.",
  description: "Dayananda Sagar University community platform for rentals, printing/Xerox and delivery.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "RENTIT",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0E3588",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-[100dvh] flex flex-col antialiased">
        <Splash />
        <PartnerOfferProvider>
          <TopNav />
          <main
            className="flex-1 w-full max-w-lg mx-auto min-h-[100dvh] flex flex-col"
            style={{
              paddingBottom: "calc(80px + env(safe-area-inset-bottom, 0px))",
            }}
          >
            {children}
          </main>
          <BottomNav />
        </PartnerOfferProvider>
      </body>
    </html>
  );
}
