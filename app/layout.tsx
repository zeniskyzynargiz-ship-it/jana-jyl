import type { Metadata, Viewport } from "next";
import "./globals.css";
import Snow from "@/components/Snow";
import { LangProvider } from "@/lib/lang";
import { serverLang } from "@/lib/lang-server";

export const metadata: Metadata = {
  title: "Jaña Jyl Party — Құпия Санта",
  description: "Онлайн Құпия Санта: шақыру сілтемесі, тілектер тізімі және жеребе. Алыстағы достарыңызбен бірге.",
  icons: { icon: "/icon-192.png", apple: "/apple-icon.png" },
  appleWebApp: { capable: true, title: "Jaña Jyl", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#0b1630", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await serverLang();
  return (
    <html lang={lang}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap&subset=cyrillic,cyrillic-ext"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="scene" />
        <Snow />
        <LangProvider initial={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
