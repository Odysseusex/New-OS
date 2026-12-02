import type { Metadata } from "next";

// «Пересчёт»: the cashiers' phone screen for counting the shelf. It installs on a home screen as its
// own app, opening straight on /count.
export const metadata: Metadata = {
  title: "Пересчёт остатков",
  manifest: "/count/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Пересчёт", statusBarStyle: "default" },
  // Its own icon (owner, 02.12.2026): boxes, a checklist and «+ −» on orange.
  icons: {
    icon: [
      { url: "/count/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/count/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/count/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export default function CountLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen min-h-[100dvh] bg-background text-foreground">{children}</div>;
}
