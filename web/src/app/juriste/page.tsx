import type { Metadata } from "next";
import { AdminCorpusStudio } from "@/components/AdminCorpusStudio";

export const metadata: Metadata = {
  title: "Espace Juriste — Former & Corriger Baolex",
  description:
    "Interface guidée en 3 étapes permettant aux juristes d'alimenter Baolex (PDF / Word) et de valider la qualité des réponses sans compétences informatiques.",
  robots: { index: false, follow: false },
};

export default function JuristeStudioPage() {
  return <AdminCorpusStudio />;
}
