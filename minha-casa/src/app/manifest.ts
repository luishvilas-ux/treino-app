import type { MetadataRoute } from "next";

/** Manifesto do PWA: permite instalar na tela inicial (Android e iOS). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Minha Casa – Central de Gestão Familiar",
    short_name: "Minha Casa",
    description: "Finanças, veículos, rotinas, agenda e compras da família.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fafafa",
    theme_color: "#4f46e5",
    lang: "pt-BR",
    categories: ["finance", "productivity", "lifestyle"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nova despesa", url: "/financeiro/lancamentos/novo?tipo=expense" },
      { name: "Nova receita", url: "/financeiro/lancamentos/novo?tipo=income" },
    ],
  };
}
