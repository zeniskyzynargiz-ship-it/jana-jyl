import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Jaña Jyl Party",
    short_name: "Jaña Jyl",
    description: "Онлайн Құпия Санта · Тайный Санта онлайн",
    start_url: "/",
    display: "standalone",
    background_color: "#0b1630",
    theme_color: "#0b1630",
    lang: "kk",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
