"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  FileSearch,
  History,
  Info,
  Loader2,
  LogIn,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Send,
  Shield,
  Sparkles,
  Trash2,
  UserCircle,
  X,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import {
  ALL_JURISDICTIONS,
  type ConversationSummary,
  type Jurisdiction,
  type LegalDomain,
  type LegalSourceArticle,
} from "@/lib/types";
import { BaolexBrand, BaolexHeroLogo } from "./BaolexBrand";
import { ChatMessageBubble, type UiChatMessage } from "./ChatMessageBubble";
import { SourcesPanel } from "./SourcesPanel";
import { ThemeToggle } from "./ThemeToggle";

interface QuotaInfo {
  planName: string;
  usedToday: number;
  dailyLimit: number;
  remaining: number;
  canExportPdf: boolean;
  isVisitor: boolean;
}

interface HealthState {
  status: string;
  indexedArticles?: number;
  supabaseConnected?: boolean;
  hasGeminiKey?: boolean;
}

const DOMAIN_FILTERS: Array<{ id: LegalDomain | "all"; label: string }> = [
  { id: "all", label: "Tous les domaines" },
  { id: "affaires", label: "Droit des affaires (OHADA)" },
  { id: "travail", label: "Droit du travail (Togo)" },
];

const STARTER_QUESTIONS = [
  "Quelles sont les conditions de constitution d'une SARL selon l'Acte uniforme OHADA (AUSCGIE) ?",
  "Quelles sont les conditions de validité et de renouvellement de la période d'essai au Togo ?",
  "Qui a la qualité de commerçant et quelles sont les obligations d'immatriculation au RCCM ?",
  "Quelles règles encadrent la forme écrite et la durée d'un CDD dans le Code du travail togolais ?",
];

export function LegalChatApp({ initialQuery }: { initialQuery?: string }) {
  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [selectedDomain, setSelectedDomain] = useState<LegalDomain | "all">("all");
  const [selectedJurisdictions, setSelectedJurisdictions] = useState<Jurisdiction[]>(
    []
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthState | null>(null);

  // Session, Quota F8 & Historique F5
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [quota, setQuota] = useState<QuotaInfo | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  // Panneau sources droit
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [activeSourceTag, setActiveSourceTag] = useState<string | null>(null);
  const [mobileSourcesOpen, setMobileSourcesOpen] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const initialQueryHandledRef = useRef(false);

  const loadConversations = useCallback(async (token: string) => {
    try {
      const res = await fetch("/api/conversations", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setConversations(data.conversations ?? []);
      }
    } catch {
      // Ignore si hors ligne
    }
  }, []);

  const loadQuota = useCallback(async (token: string | null) => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch("/api/quota", { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.quota) setQuota(data.quota as QuotaInfo);
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data: HealthState) => setHealth(data))
      .catch(() => setHealth({ status: "error", supabaseConnected: false }));

    try {
      const supabase = getSupabaseBrowserClient();
      supabase.auth.getSession().then(({ data }) => {
        const token = data.session?.access_token ?? null;
        setAccessToken(token);
        void loadQuota(token);
        if (token) void loadConversations(token);
      });
    } catch {
      void loadQuota(null);
    }
  }, [loadConversations, loadQuota]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const activeAssistantMessage =
    messages.find((m) => m.id === selectedMessageId && m.role === "assistant") ??
    [...messages].reverse().find((m) => m.role === "assistant") ??
    null;

  const toggleJurisdiction = (jur: Jurisdiction) => {
    setSelectedJurisdictions((prev) =>
      prev.includes(jur) ? prev.filter((item) => item !== jur) : [...prev, jur]
    );
  };

  const handleNewConversation = () => {
    setMessages([]);
    setActiveConversationId(null);
    setSelectedMessageId(null);
    setActiveSourceTag(null);
    setError(null);
  };

  const handleOpenConversation = async (convId: string) => {
    if (!accessToken) return;
    setError(null);
    try {
      const res = await fetch(`/api/conversations/${convId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw new Error("Impossible de charger cette conversation.");
      const data = await res.json();

      const loaded: UiChatMessage[] = (data.messages ?? []).map(
        (m: UiChatMessage, idx: number, arr: UiChatMessage[]) => ({
          ...m,
          questionText:
            m.role === "assistant" && idx > 0 ? arr[idx - 1]?.content : undefined,
        })
      );

      setMessages(loaded);
      setActiveConversationId(convId);
      const lastAssistant = [...loaded]
        .reverse()
        .find((m) => m.role === "assistant");
      setSelectedMessageId(lastAssistant?.id ?? null);
      setActiveSourceTag(
        lastAssistant?.citedSourceTags?.[0] ??
          lastAssistant?.sources?.[0]?.sourceTag ??
          null
      );
      setHistoryOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erreur de chargement de l'historique."
      );
    }
  };

  const handleRenameConversation = async (convId: string) => {
    if (!accessToken || !renameDraft.trim()) {
      setRenamingId(null);
      return;
    }
    const res = await fetch(`/api/conversations/${convId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ title: renameDraft.trim() }),
    });
    if (res.ok) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId ? { ...c, title: renameDraft.trim() } : c
        )
      );
    }
    setRenamingId(null);
  };

  const handleDeleteConversation = async (convId: string) => {
    if (!accessToken) return;
    const res = await fetch(`/api/conversations/${convId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.ok) {
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConversationId === convId) {
        handleNewConversation();
      }
    }
  };

  const submitQuestion = useCallback(
    async (questionText: string) => {
      const trimmed = questionText.trim();
      if (!trimmed || isLoading) return;

      setError(null);
      setInput("");

      const userMsgId = `user-${Date.now()}`;
      const tempAssistantId = `assistant-${Date.now() + 1}`;

      const userMsg: UiChatMessage = {
        id: userMsgId,
        role: "user",
        content: trimmed,
      };
      const streamingPlaceholder: UiChatMessage = {
        id: tempAssistantId,
        role: "assistant",
        content: "",
        questionText: trimmed,
        isStreaming: true,
        sources: [],
        citedSourceTags: [],
      };

      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setMessages((prev) => [...prev, userMsg, streamingPlaceholder]);
      setSelectedMessageId(tempAssistantId);
      setIsLoading(true);

      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

        const response = await fetch("/api/chat", {
          method: "POST",
          headers,
          body: JSON.stringify({
            question: trimmed,
            conversationId: activeConversationId ?? undefined,
            domains: selectedDomain === "all" ? undefined : [selectedDomain],
            jurisdictions:
              selectedJurisdictions.length > 0 ? selectedJurisdictions : undefined,
            history: historyPayload,
            stream: true,
          }),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.error || "Erreur lors de l'appel à Baolex.");
        }

        if (!response.body) {
          throw new Error("Flux de réponse indisponible.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const cleaned = line.trim();
            if (!cleaned) continue;
            const event = JSON.parse(cleaned) as Record<string, unknown>;

            if (event.type === "sources") {
              const sources = (event.sources ?? []) as LegalSourceArticle[];
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId ? { ...m, sources } : m
                )
              );
              if (sources[0]) setActiveSourceTag(sources[0].sourceTag);
            } else if (event.type === "delta") {
              const delta = String(event.text ?? "");
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? { ...m, content: m.content + delta }
                    : m
                )
              );
            } else if (event.type === "done") {
              const meta = (event.meta ?? {}) as Record<string, unknown>;
              const citedTags = (event.citedSourceTags ?? []) as string[];
              const persistedId = (event.messageId as string | null) ?? tempAssistantId;
              const convId = (event.conversationId as string | null) ?? activeConversationId;

              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? {
                        ...m,
                        id: persistedId,
                        content: String(event.answer ?? m.content),
                        grounded: Boolean(event.grounded),
                        citedSourceTags: citedTags,
                        isStreaming: false,
                        latencyMs: Number(meta.latencyMs ?? 0),
                        estimatedCostFcfa: Number(meta.estimatedCostFcfa ?? 0),
                      }
                    : m
                )
              );
              setSelectedMessageId(persistedId);
              if (citedTags[0]) setActiveSourceTag(citedTags[0]);
              if (convId) {
                setActiveConversationId(convId);
                if (accessToken) void loadConversations(accessToken);
              }
              void loadQuota(accessToken);
            } else if (event.type === "error") {
              throw new Error(String(event.error ?? "Erreur de génération."));
            }
          }
        }
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
        setError(
          err instanceof Error
            ? err.message
            : "Impossible de contacter l'API Baolex."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [
      accessToken,
      activeConversationId,
      isLoading,
      loadConversations,
      messages,
      selectedDomain,
      selectedJurisdictions,
    ]
  );

  // Permet de lancer une question pré-remplie depuis /recherche (?q=...)
  useEffect(() => {
    if (initialQuery && !initialQueryHandledRef.current) {
      initialQueryHandledRef.current = true;
      setInput(initialQuery);
    }
  }, [initialQuery]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submitQuestion(input);
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F5EEE2]">
      {/* F10 — Bandeau permanent d'avertissement */}
      <div className="flex shrink-0 items-center justify-center gap-2 bg-[#261409] px-4 py-1.5 text-center text-[11px] text-[#EFE3CE]">
        <Info className="h-3.5 w-3.5 shrink-0 text-[#E6B852]" />
        <span>
          <strong className="font-serif text-[#FCF9F4]">Baolex</strong> est un outil
          d&apos;aide à la recherche juridique (OHADA &amp; droit togolais) fondé
          sur un corpus contrôlé — il ne remplace pas un avocat.
        </span>
      </div>

      {/* Barre supérieure Baolex */}
      <header className="flex shrink-0 items-center justify-between border-b border-[#E5D8C3] bg-[#FCF9F4] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5D8C3] bg-white text-[#4A3321] transition-colors hover:border-[#C68B22] hover:bg-[#FDF5E3]"
            title="Historique des conversations (F5)"
          >
            <History className="h-4 w-4" />
          </button>

          <BaolexBrand
            size="md"
            showBadge
            animated={isLoading}
            subtitle="IA juridique sourcée · OHADA & Droit togolais"
          />
        </div>

        <div className="flex items-center gap-2">
          {health && (
            <div
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium xl:inline-flex ${
                health.supabaseConnected && health.hasGeminiKey
                  ? "border-[#D49B35]/40 bg-[#FDF5E3] text-[#7C4F0D]"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  health.supabaseConnected ? "bg-[#C68B22]" : "bg-amber-500"
                }`}
              />
              {health.supabaseConnected
                ? `${health.indexedArticles ?? 0} passages actifs`
                : "Base hors ligne"}
            </div>
          )}

          {quota && (
            <Link
              href="/tarifs"
              className="hidden items-center gap-1 rounded-full border border-[#E5D8C3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#4A3321] transition-colors hover:border-[#C68B22] xl:inline-flex"
              title={`Plan actif : ${quota.planName}`}
            >
              {quota.remaining}/{quota.dailyLimit} q. restantes
            </Link>
          )}

          <Link
            href="/verifier"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D8C3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4A3321] transition-colors hover:border-[#C68B22] hover:bg-[#FDF5E3]"
          >
            <FileSearch className="h-3.5 w-3.5 text-[#B47C1A]" />
            <span className="hidden md:inline">Vérifier doc</span>
          </Link>

          <Link
            href="/recherche"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D8C3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4A3321] transition-colors hover:border-[#C68B22] hover:bg-[#FDF5E3]"
          >
            <Search className="h-3.5 w-3.5 text-[#B47C1A]" />
            <span className="hidden sm:inline">Textes</span>
          </Link>

          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D8C3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4A3321] transition-colors hover:border-[#C68B22] hover:bg-[#FDF5E3]"
            title="Nouvelle conversation"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>

          <ThemeToggle />

          <button
            type="button"
            onClick={() => setMobileSourcesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D8C3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4A3321] hover:bg-[#FDF5E3] lg:hidden"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#B47C1A]" />
            ({activeAssistantMessage?.sources?.length ?? 0})
          </button>

          {accessToken ? (
            <Link
              href="/compte"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D8C3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4A3321] transition-colors hover:border-[#C68B22] hover:bg-[#FDF5E3]"
            >
              <UserCircle className="h-3.5 w-3.5 text-[#B47C1A]" />
              <span className="hidden md:inline">Compte</span>
            </Link>
          ) : (
            <Link
              href="/connexion"
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#C68B22] to-[#A66F12] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-95"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Connexion</span>
            </Link>
          )}

          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#261409] px-2.5 py-1.5 text-xs font-medium text-[#F5E6CA] transition-colors hover:bg-[#3B2110]"
            title="Espace Administrateur"
          >
            <Shield className="h-3.5 w-3.5 text-[#E6B852]" />
          </Link>
        </div>
      </header>

      {/* Corps principal */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Tiroir / Panneau latéral gauche : Historique F5 */}
        {historyOpen && (
          <aside className="flex w-72 shrink-0 flex-col border-r border-[#E5D8C3] bg-[#FCF9F4]">
            <div className="flex items-center justify-between border-b border-[#E5D8C3] px-4 py-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#7A614B]">
                Historique (F5)
              </span>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="rounded-lg p-1 text-[#7A614B] hover:bg-[#F5EEE2] hover:text-[#261409]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {!accessToken ? (
                <div className="rounded-xl border border-dashed border-[#DFD0B8] bg-[#F7F1E7] p-4 text-center text-xs text-[#7A614B]">
                  <p className="font-medium text-[#261409]">
                    Connectez-vous pour conserver votre historique
                  </p>
                  <p className="mt-1 text-[11px]">
                    Vos recherches, citations et conversations seront sauvegardées
                    en toute confidentialité.
                  </p>
                </div>
              ) : conversations.length === 0 ? (
                <p className="px-2 py-4 text-center text-xs text-[#8C735B]">
                  Aucune conversation enregistrée pour le moment.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {conversations.map((conv) => (
                    <div
                      key={conv.id}
                      className={`group flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-xs transition-colors ${
                        activeConversationId === conv.id
                          ? "bg-[#FDF5E3] text-[#7C4F0D]"
                          : "text-[#4A3321] hover:bg-[#F5EEE2]"
                      }`}
                    >
                      {renamingId === conv.id ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => void handleRenameConversation(conv.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              void handleRenameConversation(conv.id);
                            }
                            if (e.key === "Escape") setRenamingId(null);
                          }}
                          className="flex-1 rounded border border-[#C68B22] bg-white px-2 py-0.5 text-xs focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleOpenConversation(conv.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#B47C1A]" />
                          <span className="truncate">{conv.title}</span>
                        </button>
                      )}

                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(conv.id);
                            setRenameDraft(conv.title);
                          }}
                          className="rounded p-1 text-[#7A614B] hover:bg-white hover:text-[#261409]"
                          title="Renommer"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteConversation(conv.id)}
                          className="rounded p-1 text-[#7A614B] hover:bg-white hover:text-red-600"
                          title="Supprimer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Zone principale Chat + Panneau sources */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_430px]">
          <section className="flex min-h-0 flex-col bg-[#F7F1E7]">
            {/* Barre de filtres */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5D8C3] bg-[#FCF9F4]/90 px-4 py-2.5 sm:px-6">
              <div className="flex flex-wrap items-center gap-1.5">
                {DOMAIN_FILTERS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDomain(d.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      selectedDomain === d.id
                        ? "bg-[#261409] text-[#FCF9F4] shadow-sm"
                        : "bg-[#F5EEE2] text-[#5C4330] hover:bg-[#EAE0CE]"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {ALL_JURISDICTIONS.map((jur) => {
                  const active = selectedJurisdictions.includes(jur);
                  return (
                    <button
                      key={jur}
                      type="button"
                      onClick={() => toggleJurisdiction(jur)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? "bg-[#C68B22] text-white"
                          : "bg-[#F5EEE2] text-[#7A614B] hover:bg-[#EAE0CE]"
                      }`}
                    >
                      {jur}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fil de conversation */}
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
              <div className="mx-auto max-w-3xl space-y-5">
                {messages.length === 0 ? (
                  <div className="rounded-2xl border border-[#E5D8C3] bg-white p-6 shadow-sm sm:p-8">
                    <div className="flex flex-col items-center text-center">
                      <BaolexHeroLogo className="h-28 sm:h-36" />

                      <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#D49B35]/35 bg-[#FDF5E3] px-3 py-1 text-xs font-medium text-[#8A5A10]">
                        <Sparkles className="h-3.5 w-3.5 text-[#C68B22]" />
                        Sagesse juridique &amp; IA sourcée · Registre F15
                      </div>

                      <h2 className="mt-4 font-serif text-xl font-bold text-[#261409] sm:text-2xl">
                        Interrogez le droit OHADA et le droit du travail togolais
                      </h2>
                      <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#5C4330]">
                        Baolex répond en continu à partir des passages officiels
                        indexés, cite chaque article et son statut, et refuse
                        d&apos;extrapoler hors corpus.
                      </p>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {STARTER_QUESTIONS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => void submitQuestion(q)}
                          className="rounded-xl border border-[#E5D8C3] bg-[#FCF9F4] p-3.5 text-left text-xs leading-relaxed text-[#4A3321] transition-all hover:border-[#C68B22] hover:bg-[#FDF5E3] hover:text-[#261409] hover:shadow-xs"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <ChatMessageBubble
                      key={msg.id}
                      message={msg}
                      accessToken={accessToken}
                      canExportPdf={Boolean(quota?.canExportPdf)}
                      isSelectedForSources={activeAssistantMessage?.id === msg.id}
                      onSelectMessage={() => {
                        if (msg.role === "assistant") {
                          setSelectedMessageId(msg.id);
                        }
                      }}
                      onClickSourceTag={(tag) => {
                        setSelectedMessageId(msg.id);
                        setActiveSourceTag(tag);
                        setMobileSourcesOpen(true);
                      }}
                    />
                  ))
                )}

                {error && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>{error}</p>
                  </div>
                )}

                <div ref={bottomRef} />
              </div>
            </div>

            {/* Zone de saisie */}
            <div className="shrink-0 border-t border-[#E5D8C3] bg-[#FCF9F4] px-4 py-3.5 sm:px-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitQuestion(input);
                }}
                className="mx-auto max-w-3xl"
              >
                <div className="flex items-end gap-2 rounded-2xl border border-[#DFD0B8] bg-white p-2 shadow-xs focus-within:border-[#C68B22] focus-within:ring-2 focus-within:ring-[#C68B22]/20">
                  <textarea
                    rows={2}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Posez une question en français sur un Acte uniforme OHADA ou le Code du travail togolais…"
                    className="max-h-36 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-[#261409] placeholder:text-[#8C735B] focus:outline-none"
                    disabled={isLoading}
                  />
                  <button
                    type="submit"
                    disabled={isLoading || input.trim().length < 3}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C68B22] to-[#9E6A11] px-4 text-xs font-semibold text-white shadow-sm transition-all hover:opacity-95 disabled:cursor-not-allowed disabled:from-[#D5C7B2] disabled:to-[#D5C7B2] disabled:text-[#8C735B]"
                  >
                    {isLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span className="hidden sm:inline">Rechercher</span>
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7A614B]">
                  <span>
                    {quota
                      ? `${quota.planName} · ${quota.remaining}/${quota.dailyLimit} question(s) restante(s) aujourd'hui`
                      : "Baolex · OHADA & Droit togolais"}
                  </span>
                  <div className="flex items-center gap-3">
                    <Link href="/tarifs" className="hover:text-[#261409] hover:underline">
                      Tarifs
                    </Link>
                    <Link href="/a-propos" className="hover:text-[#261409] hover:underline">
                      À propos
                    </Link>
                    <Link href="/mentions-legales" className="hover:text-[#261409] hover:underline">
                      CGU &amp; Confidentialité
                    </Link>
                  </div>
                </div>
              </form>
            </div>
          </section>

          {/* Panneau latéral droit */}
          <div className="hidden min-h-0 lg:block">
            <SourcesPanel
              sources={activeAssistantMessage?.sources ?? []}
              citedSourceTags={activeAssistantMessage?.citedSourceTags ?? []}
              activeSourceTag={activeSourceTag}
              onSelectSource={setActiveSourceTag}
            />
          </div>
        </div>
      </div>

      {/* Tiroir mobile sources */}
      {mobileSourcesOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#261409]/45 lg:hidden">
          <div className="relative flex h-full w-full max-w-md flex-col bg-[#FCF9F4] shadow-xl">
            <button
              type="button"
              onClick={() => setMobileSourcesOpen(false)}
              className="absolute right-3 top-3 z-10 rounded-lg p-1.5 text-[#7A614B] hover:bg-[#F5EEE2]"
              aria-label="Fermer le panneau des sources"
            >
              <X className="h-4 w-4" />
            </button>
            <SourcesPanel
              sources={activeAssistantMessage?.sources ?? []}
              citedSourceTags={activeAssistantMessage?.citedSourceTags ?? []}
              activeSourceTag={activeSourceTag}
              onSelectSource={setActiveSourceTag}
            />
          </div>
        </div>
      )}
    </div>
  );
}
