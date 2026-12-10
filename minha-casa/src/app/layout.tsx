import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { getUiPrefs } from "@/lib/dal";
import { UiPrefsProvider } from "@/components/layout/ui-prefs";
import { ServiceWorker } from "@/components/layout/service-worker";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Minha Casa", template: "%s · Minha Casa" },
  description: "Central de gestão familiar: finanças, veículos, rotinas, agenda e compras.",
  applicationName: "Minha Casa",
  appleWebApp: { capable: true, title: "Minha Casa", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#4f46e5" },
    { media: "(prefers-color-scheme: dark)", color: "#18181b" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/**
 * Aplica o tema antes da pintura (sem "piscar"): cookie "theme" =
 * light | dark | system (padrão, segue o aparelho).
 */
const themeScript = `(function(){try{var m=document.cookie.match(/(?:^|; )theme=(light|dark|system)/);var t=m?m[1]:'system';if(t==='system'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}})()`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const prefs = await getUiPrefs();
  return (
    <html
      lang="pt-BR"
      data-theme={prefs.theme === "system" ? undefined : prefs.theme}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <UiPrefsProvider initialTheme={prefs.theme} initialHideValues={prefs.hideValues}>
          {children}
        </UiPrefsProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
