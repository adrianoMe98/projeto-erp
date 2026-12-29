import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "ERP · Gestão",
    short_name: "ERP",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0b0c10",
    theme_color: "#0b0c10",
    icons: [192, 512].map((tamanho) => ({
      src: `/icone/${tamanho}`,
      sizes: `${tamanho}x${tamanho}`,
      type: "image/png",
      purpose: "any",
    })),
  };
}
