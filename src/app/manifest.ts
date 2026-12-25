import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Acueducto Hato",
    short_name: "Acueducto Hato",
    description: "Consulta de titulares y gestión de caja del Acueducto Hato.",
    lang: "es-CO",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#073c40",
    theme_color: "#073c40",
    icons: [
      { src: "/hato-192.png", sizes: "192x192", type: "image/png" },
      { src: "/hato-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/hato-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
