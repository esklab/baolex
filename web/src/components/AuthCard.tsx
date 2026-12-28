"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mail,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { BaolexBrand, BaolexHeroLogo } from "./BaolexBrand";

type AuthMode = "login" | "signup" | "reset";

export function AuthCard() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      const supabase = getSupabaseBrowserClient();

      if (mode === "login") {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (err) throw new Error(err.message);
        router.push("/");
        router.refresh();
      } else if (mode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}/`,
          },
        });
        if (err) throw new Error(err.message);
        if (data.session) {
          router.push("/");
          router.refresh();
        } else {
          setInfo(
            "Compte créé ! Vérifiez votre boîte de réception pour confirmer votre adresse e-mail avant de vous connecter."
          );
        }
      } else {
        const { error: err } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo: `${window.location.origin}/compte`,
          }
        );
        if (err) throw new Error(err.message);
        setInfo(
          "Si un compte correspond à cet e-mail, un lien de réinitialisation vient de vous être envoyé."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erreur d'authentification."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: err } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/`,
        },
      });
      if (err) throw new Error(err.message);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Connexion Google indisponible (vérifiez la configuration OAuth Supabase)."
      );
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5EEE2] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[#E5D8C3] bg-white p-7 shadow-sm">
        <div className="flex items-center justify-between">
          <BaolexBrand href="/" size="sm" />
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#7A614B] hover:text-[#261409]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Retour
          </Link>
        </div>

        <div className="mt-5 flex justify-center">
          <BaolexHeroLogo className="h-24" />
        </div>

        {/* Onglets Connexion / Inscription */}
        <div className="mt-5 flex gap-1 rounded-xl bg-[#F5EEE2] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
              setInfo(null);
            }}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold ${
              mode === "login"
                ? "bg-white text-[#261409] shadow-sm"
                : "text-[#7A614B]"
            }`}
          >
            Connexion
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
              setInfo(null);
            }}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold ${
              mode === "signup"
                ? "bg-white text-[#261409] shadow-sm"
                : "text-[#7A614B]"
            }`}
          >
            Créer un compte
          </button>
        </div>

        <h1 className="mt-5 font-serif text-lg font-bold text-[#261409]">
          {mode === "login"
            ? "Accédez à votre espace Baolex"
            : mode === "signup"
              ? "Créez votre compte gratuit (5 questions/jour)"
              : "Réinitialiser votre mot de passe"}
        </h1>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{info}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === "signup" && (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nom complet
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex. : Kofi Mensah"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Adresse e-mail
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@domaine.tg"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {mode !== "reset" && (
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-700">
                  Mot de passe
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => setMode("reset")}
                    className="text-[11px] font-medium text-[#9E6A11] hover:underline"
                  >
                    Mot de passe oublié ?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 caractères"
                className="mt-1 w-full rounded-xl border border-[#DFD0B8] px-3.5 py-2.5 text-sm text-[#261409] focus:border-[#C68B22] focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C68B22] to-[#9E6A11] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Mail className="h-4 w-4" />
            )}
            {mode === "login"
              ? "Se connecter"
              : mode === "signup"
                ? "Créer mon compte"
                : "Envoyer le lien"}
          </button>
        </form>

        {mode !== "reset" && (
          <>
            <div className="my-4 flex items-center gap-3 text-[11px] text-slate-400">
              <div className="h-px flex-1 bg-slate-200" />
              ou
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Continuer avec Google
            </button>
          </>
        )}

        <p className="mt-5 text-center text-[11px] text-slate-500">
          En utilisant Baolex, vous acceptez nos{" "}
          <Link href="/mentions-legales" className="underline">
            conditions d&apos;utilisation et politique de confidentialité
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
