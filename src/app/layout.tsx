import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Outfit } from "next/font/google";
import { Suspense } from "react";
import { AutoBackupRunner } from "@/components/AutoBackupRunner";
import { ClubBackground } from "@/components/ClubBackground";
import { IosViewportFix } from "@/components/IosViewportFix";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { Nav } from "@/components/Nav";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { SiteFooter } from "@/components/SiteFooter";
import { ToastHost } from "@/components/ToastHost";
import "./globals.css";

const brandFont = Barlow_Condensed({
  variable: "--font-brand",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const bodyFont = Outfit({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "FootManager",
  description:
    "Gère ton effectif et compose ta feuille de match : titulaires, remplaçants et formation.",
  applicationName: "FootManager",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "FootManager",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    apple: "/stade-spiritain-logo.jpg",
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#070f14",
  // Android Chrome : le clavier redimensionne la page au lieu de la recouvrir
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${brandFont.variable} ${bodyFont.variable} h-full antialiased`}
    >
      <body className="flex min-h-dvh flex-col bg-[var(--ink)] font-[family-name:var(--font-body)] text-[var(--foreground)]">
        <IosViewportFix />
        <AutoBackupRunner />
        <ClubBackground />
        <Suspense
          fallback={
            <header className="h-[72px] border-b border-[var(--line)]" />
          }
        >
          <Nav />
        </Suspense>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-[calc(5.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-8 md:px-8 md:py-10 md:pb-10 lg:px-10">
          {children}
        </main>
        <SiteFooter />
        <Suspense fallback={null}>
          <MobileBottomNav />
        </Suspense>
        <ToastHost />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
