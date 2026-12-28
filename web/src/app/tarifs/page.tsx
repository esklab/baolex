import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Check, Smartphone } from "lucide-react";
import { BaolexHeroLogo } from "@/components/BaolexBrand";
import { getSupabaseServerClient } from "@/lib/supabase";

export const metadata: Metadata = {
  title: "Tarifs & Plans — Baolex",
  description:
    "Découvrez les plans Baolex (Gratuit, Étudiant, Pro) pour la recherche juridique sourcée OHADA et Togo.",
};

export const dynamic = "force-dynamic";

interface PlanRow {
  code: string;
  name: string;
  description: string;
  price_fcfa: number;
  daily_question_limit: number;
  daily_doc_check_limit: number;
  can_export_pdf: boolean;
  features: string[];
}

export default async function TarifsPage() {
  let plans: PlanRow[] = [];
  try {
    const supabase = getSupabaseServerClient();
    const { data } = await supabase
      .from("plans")
      .select(
        "code, name, description, price_fcfa, daily_question_limit, daily_doc_check_limit, can_export_pdf, features"
      )
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    plans = (data ?? []) as PlanRow[];
  } catch {
    plans = [];
  }

  return (
    <div className="min-h-screen bg-[#F5EEE2] px-4 py-10">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C4330] hover:text-[#261409]"
          >
            <ArrowLeft className="h-4 w-4" />
            Retour à Baolex
          </Link>
          <div className="flex items-center gap-3 text-xs">
            <Link href="/a-propos" className="text-[#5C4330] hover:text-[#261409]">
              À propos
            </Link>
            <Link
              href="/mentions-legales"
              className="text-[#5C4330] hover:text-[#261409]"
            >
              Mentions légales
            </Link>
          </div>
        </div>

        <div className="mt-8 text-center">
          <BaolexHeroLogo className="h-24 sm:h-28" />
          <h1 className="mt-5 font-serif text-3xl font-bold tracking-tight text-[#261409]">
            Des plans transparents en FCFA
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-[#5C4330]">
            Commencez gratuitement (5 questions/jour), puis évoluez selon vos
            besoins en droit OHADA et droit du travail togolais. Paiement par
            Mobile Money (TMoney / Flooz) et carte bancaire.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {plans.map((plan) => {
            const isHighlighted = plan.code === "pro";
            return (
              <div
                key={plan.code}
                className={`flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${
                  isHighlighted
                    ? "border-[#C68B22] ring-2 ring-[#E6B852]/35"
                    : "border-[#E5D8C3]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-lg font-bold text-[#261409]">
                    {plan.name}
                  </h2>
                  {isHighlighted && (
                    <span className="rounded-full border border-[#D49B35]/40 bg-[#FDF5E3] px-2.5 py-0.5 text-[10px] font-bold text-[#8A5A10]">
                      Recommandé
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-[#7A614B]">{plan.description}</p>

                <div className="mt-5">
                  <span className="text-3xl font-extrabold text-[#261409]">
                    {plan.price_fcfa.toLocaleString("fr-FR")} FCFA
                  </span>
                  {plan.price_fcfa > 0 && (
                    <span className="text-xs text-[#7A614B]"> / mois</span>
                  )}
                </div>

                <ul className="mt-6 flex-1 space-y-2.5 text-xs text-[#4A3321]">
                  {(Array.isArray(plan.features) ? plan.features : []).map(
                    (feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C68B22]" />
                        <span>{feat}</span>
                      </li>
                    )
                  )}
                </ul>

                <Link
                  href={plan.price_fcfa === 0 ? "/connexion" : "/compte"}
                  className={`mt-6 inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold transition-all ${
                    isHighlighted
                      ? "bg-gradient-to-r from-[#C68B22] to-[#9E6A11] text-white shadow-sm hover:opacity-95"
                      : "bg-[#261409] text-[#FCF9F4] hover:bg-[#3B2110]"
                  }`}
                >
                  {plan.price_fcfa === 0
                    ? "Commencer gratuitement"
                    : "Activer ce plan (Mobile Money / Carte)"}
                </Link>
              </div>
            );
          })}
        </div>

        <div className="mt-8 flex items-center justify-center gap-2 rounded-2xl border border-[#E5D8C3] bg-white p-4 text-xs text-[#5C4330]">
          <Smartphone className="h-4 w-4 text-[#C68B22]" />
          <span>
            Paiement Mobile Money (TMoney, Flooz) &amp; cartes bancaires avec
            activation automatique par webhook sécurisé (Lot 4).
          </span>
        </div>
      </div>
    </div>
  );
}
