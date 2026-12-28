import type { MetadataRoute } from "next";

/**
 * Manifeste PWA Baolex (Section 6) : rend l'application installable sur téléphone Android/iOS
 * avec l'identité visuelle Ébène, Ivoire & Or Baolex.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Baolex — IA Juridique OHADA & Droit Togolais",
    short_name: "Baolex",
    description:
      "Assistant de recherche juridique sourcé exclusivement en droit OHADA et droit togolais.",
    start_url: "/",
    display: "standalone",
    background_color: "#FCF9F4",
    theme_color: "#261409",
    lang: "fr",
    categories: ["business", "education", "productivity"],
    icons: [
      {
        src: "/brand/baolex-icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/brand/baolex-icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
