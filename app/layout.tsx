import type { Metadata, Viewport } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import { OrientationLockOverlay } from "@/src/components/OrientationLockOverlay";
import { RadarErrosClient } from "@/src/components/RadarErrosClient";
import { ServiceWorkerRegistrar } from "@/src/components/ServiceWorkerRegistrar";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#021849",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Peneira FC",
  applicationName: "Peneira FC",
  description: "Lista semanal, pagamentos e sorteio equilibrado de times de futebol",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Peneira FC",
    statusBarStyle: "black-translucent",
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("peneira_fc_theme");if(t==="dark"){document.documentElement.classList.add("dark");}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${inter.variable} ${geistMono.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen flex flex-col bg-[#f4f7fc] text-[#1a1a2e] transition-colors duration-200 dark:bg-[#040b18] dark:text-[#f1f5f9]">
        <ServiceWorkerRegistrar />
        <RadarErrosClient />
        <OrientationLockOverlay />
        {children}
      </body>
    </html>
  );
}
