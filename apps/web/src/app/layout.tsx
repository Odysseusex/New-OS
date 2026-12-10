import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { UI_SCALE_BOOT_SCRIPT } from "@/lib/ui-scale";
import { UI_PALETTE_BOOT_SCRIPT } from "@/lib/ui-palette";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "ArAmir OS — Платформа управления пекарней",
  description: "Единая платформа управления пекарней Ar-Amir",
  // A static file (not app/manifest.ts) so /crm can point at its own manifest.
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ArAmir OS",
  },
};

export const viewport: Viewport = {
  themeColor: "#a85333",
  width: "device-width",
  initialScale: 1,
  // A phone must not zoom the page in when a field is tapped (it then stays zoomed and
  // everything has to be dragged sideways).
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The scale script may set a font size on <html> before React hydrates.
    <html lang="ru" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: UI_SCALE_BOOT_SCRIPT + UI_PALETTE_BOOT_SCRIPT }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
