import { cn, ThemeProvider, Toaster } from "@paramlab/ui";
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Onest } from "next/font/google";
import type { ReactNode } from "react";
import { SITE_URL } from "~/components/landing/data";
import { YandexMetrika } from "~/components/landing/yandex-metrika";
import { ORPCReactProvider } from "~/orpc/react";

import "~/app/styles.css";

const title =
  "ParamLab — 3D-печать STL и готовых изделий с доставкой по России";
const description =
  "Печать готовых 3D-моделей STL/STEP/3MF и проверенных изделий ParamLab без моделирования по фото или описанию. PLA, PETG, ABS/ASA, TPU, PA, PC и CF/GF-композиты. Доставка через Ozon.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title,
  description,
  openGraph: {
    type: "website",
    locale: "ru_RU",
    url: SITE_URL,
    siteName: "ParamLab",
    title,
    description,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F7F9" },
    { media: "(prefers-color-scheme: dark)", color: "#101113" },
  ],
};

// Кириллица нужна обоим шрифтам: весь текст страницы на русском.
const onestSans = Onest({
  subsets: ["latin", "cyrillic"],
  variable: "--font-geist-sans",
});
const plexMono = IBM_Plex_Mono({
  weight: ["400", "500"],
  subsets: ["latin", "cyrillic"],
  variable: "--font-geist-mono",
});

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body
        className={cn(
          "min-h-screen bg-lab-bg font-sans text-lab-text antialiased selection:bg-brand-action selection:text-brand-action-foreground",
          onestSans.variable,
          plexMono.variable,
        )}
      >
        <ThemeProvider>
          <ORPCReactProvider>{children}</ORPCReactProvider>
          <Toaster />
        </ThemeProvider>
        <YandexMetrika />
      </body>
    </html>
  );
}
