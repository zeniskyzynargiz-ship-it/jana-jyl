import type { Metadata, Viewport } from "next";
import "./globals.css";
import Snow from "@/components/Snow";

export const metadata: Metadata = {
  title: "Jaña Jyl Party — Құпия Санта",
  description: "Онлайн Құпия Санта: шақыру сілтемесі, тілектер тізімі және жеребе. Алыстағы достарыңызбен бірге.",
};

export const viewport: Viewport = { themeColor: "#0b1630", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="kk">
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
        {children}
      </body>
    </html>
  );
}
