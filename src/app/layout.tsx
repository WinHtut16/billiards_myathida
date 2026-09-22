import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, IBM_Plex_Mono, Noto_Sans_Myanmar } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { LanguageProvider } from "@/lib/i18n/LanguageProvider";
import type { Lang } from "@/lib/i18n/dictionary";
import { Toaster } from "@/components/ui/sonner";
import { SWRegister } from "@/components/pwa/SWRegister";

// Var names match the shared admin-suite convention (design/tokens.css,
// same as PointSystem_AkoATP and MyaThida_Game) so font-sans/font-mono
// resolve identically across all three apps. See globals.css @theme inline
// for how these forward into Tailwind's own --font-sans/--font-mono tokens.
const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["500", "600"],
});

const notoMyanmar = Noto_Sans_Myanmar({
  variable: "--font-noto-my",
  subsets: ["myanmar"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "MyaThida Billiard & Snooker Club — Admin POS",
  description: "Table sessions, orders and reports for MyaThida Billiard & Snooker Club.",
  // Links the hub's (PointSystem_AkoATP) manifest — this zone has none of its
  // own. Origin-absolute, not basePath-relative: Next passes `manifest`
  // through verbatim with no basePath resolution, so this must stay
  // "/pwa/manifest.webmanifest", never a path under /admin/billiards. See
  // "Admin Installable PWA" in the hub's CLAUDE.md.
  manifest: "/pwa/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "MyaThida Admin",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  // Oxblood, matching this app's accent in PointSystem_AkoATP/lib/apps.ts.
  // Literal because next/head's themeColor meta can't reference a CSS var —
  // was still the pre-rebrand green (#2f6d4f) until now.
  themeColor: "#8a3324",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const initialLang = (cookieStore.get("lang")?.value as Lang | undefined) ?? "en";

  return (
    <html
      lang={initialLang}
      data-app="billiards"
      className={`${plexSans.variable} ${plexMono.variable} ${notoMyanmar.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <LanguageProvider initialLang={initialLang}>{children}</LanguageProvider>
        <Toaster position="bottom-center" />
        <SWRegister />
      </body>
    </html>
  );
}
