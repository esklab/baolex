import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BookCheck, ShieldCheck } from "lucide-react";
import { BaolexHeroLogo } from "@/components/BaolexBrand";

export const metadata: Metadata = {
  title: "À propos — Baolex",
  description:
    "Découvrez la mission, la méthodologie anti-hallucination et le registre des sources de Baolex.",
};

export default function AProposPage() {
  return (
    <div className="min-h-screen bg-[#F5EEE2] px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C4330] hover:text-[#261409]"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour à Baolex
        </Link>

        <article className="rounded-2xl border border-[#E5D8C3] bg-white p-8 shadow-sm">
          <div className="flex flex-col items-center text-center">
            <BaolexHeroLogo className="h-28 sm:h-32" />
            <h1 className="mt-5 font-serif text-2xl font-bold text-[#261409]">
              À propos de Baolex
            </h1>
            <p className="mt-1 text-xs text-[#7A614B]">
              Plateforme d&apos;IA juridique spécialisée OHADA &amp; Droit togolais
            </p>
          </div>

          <div className="mt-6 space-y-4 text-sm leading-relaxed text-[#4A3321]">
            <p>
              <strong>Baolex</strong> — de <em>Baobab</em> (l&apos;arbre à
              palabres, symbole d&apos;ancrage, de sagesse et de justice en
              Afrique) et <em>Lex</em> (la Loi) — aide les professionnels du
              droit, entreprises, responsables RH et étudiants à retrouver
              rapidement les dispositions exactes du{" "}
              <strong>droit des affaires OHADA</strong> et du{" "}
              <strong>droit positif togolais</strong>.
            </p>

            <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
              <div className="rounded-xl border border-[#E5D8C3] bg-[#FCF9F4] p-4">
                <div className="flex items-center gap-2 font-semibold text-[#261409]">
                  <ShieldCheck className="h-4 w-4 text-[#C68B22]" />
                  Zéro hallucination assumée
                </div>
                <p className="mt-1.5 text-xs text-[#5C4330]">
                  Chaque réponse s&apos;appuie exclusivement sur des passages
                  vérifiés du corpus. Sans texte pertinent, Baolex refuse
                  d&apos;inventer ou d&apos;importer du droit étranger.
                </p>
              </div>

              <div className="rounded-xl border border-[#E5D8C3] bg-[#FCF9F4] p-4">
                <div className="flex items-center gap-2 font-semibold text-[#261409]">
                  <BookCheck className="h-4 w-4 text-[#C68B22]" />
                  Registre des sources traçable
                </div>
                <p className="mt-1.5 text-xs text-[#5C4330]">
                  Aucun robot ne collecte de site tiers. Chaque texte importé
                  dispose d&apos;une fiche de droits, d&apos;une date d&apos;entrée
                  en vigueur et d&apos;un statut (en vigueur, modifié, abrogé).
                </p>
              </div>
            </div>

            <p className="pt-2 text-xs text-[#7A614B]">
              Contact :{" "}
              <a
                href="mailto:contact@baolex.tg"
                className="font-semibold text-[#9E6A11] underline"
              >
                contact@baolex.tg
              </a>
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}
