import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, IBM_Plex_Mono, Noto_Sans_Myanmar } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { LanguageProvider } from "@/lib/i18n/LanguageProvider";
import type { Lang } from "@/lib/i18n/dictionary";
import { Toaster } from "@/components/ui/sonner";
import { SWRegister } from "@/components/pwa/SWRegister";

const plexSans = IBM_Plex_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["500", "600"],
});

const notoMyanmar = Noto_Sans_Myanmar({
  variable: "--font-myanmar",
  subsets: ["myanmar"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "MyaThida Billiards — Admin POS",
  description: "Table sessions, orders and reports for MyaThida Billiards.",
  appleWebApp: {
    capable: true,
    title: "MyaThida",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#2f6d4f",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const initialLang = (cookieStore.get("mt-pos-lang")?.value as Lang | undefined) ?? "en";

  return (
    <html
      lang={initialLang}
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
