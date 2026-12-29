"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  MessageSquareText,
  Send,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import type { LegalSourceArticle } from "@/lib/types";

interface FeedbackReviewItem {
  id: string;
  question_text: string;
  answer_text: string;
  sources_snapshot: Array<{
    sourceTag?: string;
    citation?: string;
    jurisdiction?: string;
  }>;
  rating: "useful" | "incorrect";
  comment: string | null;
  proposed_correction: string | null;
  review_status: "pending" | "reviewed" | "resolved";
  created_at: string;
}

interface JuristTestAndReviewProps {
  accessToken: string;
  initialQuestion?: string;
}

export function JuristTestAndReview({
  accessToken,
  initialQuestion = "",
}: JuristTestAndReviewProps) {
  // Colonne 1 : Bac à sable de test en direct
  const [question, setQuestion] = useState(initialQuestion);
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<LegalSourceArticle[]>([]);
  const [citedTags, setCitedTags] = useState<string[]>([]);
  const [testedQuestion, setTestedQuestion] = useState("");
  const [showCorrectionBox, setShowCorrectionBox] = useState(false);
  const [correctionNote, setCorrectionNote] = useState("");
  const [ratingSaved, setRatingSaved] = useState<"useful" | "incorrect" | null>(
    null
  );

  // Colonne 2 : File des réponses à corriger (F7)
  const [filter, setFilter] = useState<"pending" | "reviewed" | "resolved" | "all">(
    "pending"
  );
  const [items, setItems] = useState<FeedbackReviewItem[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    if (initialQuestion) setQuestion(initialQuestion);
  }, [initialQuestion]);

  const loadQueue = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const qs = filter === "all" ? "" : `?status=${filter}`;
      const res = await fetch(`/api/admin/feedback${qs}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        const rows = (data.items ?? []) as FeedbackReviewItem[];
        setItems(rows);
        const nextDrafts: Record<string, string> = {};
        for (const r of rows) {
          nextDrafts[r.id] = r.proposed_correction ?? "";
        }
        setDrafts(nextDrafts);
      }
    } finally {
      setLoadingQueue(false);
    }
  }, [accessToken, filter]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (q.length < 3 || testing) return;

    setTesting(true);
    setTestError(null);
    setAnswer("");
    setSources([]);
    setCitedTags([]);
    setTestedQuestion(q);
    setRatingSaved(null);
    setShowCorrectionBox(false);
    setCorrectionNote("");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ question: q, stream: true }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Erreur lors du test de Baolex.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const evt = JSON.parse(line) as {
              type: string;
              text?: string;
              sources?: LegalSourceArticle[];
              citedSourceTags?: string[];
              error?: string;
            };
            if (evt.type === "meta" && evt.sources) {
              setSources(evt.sources);
            } else if (evt.type === "chunk" && evt.text) {
              setAnswer((prev) => prev + evt.text);
            } else if (evt.type === "done") {
              if (evt.citedSourceTags) setCitedTags(evt.citedSourceTags);
            } else if (evt.type === "error" && evt.error) {
              setTestError(evt.error);
            }
          } catch {
            // Ignore ligne partielle
          }
        }
      }
    } catch (err) {
      setTestError(
        err instanceof Error ? err.message : "Impossible d'interroger Baolex."
      );
    } finally {
      setTesting(false);
    }
  };

  const handleSaveSandboxFeedback = async (
    rating: "useful" | "incorrect",
    note?: string
  ) => {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        question: testedQuestion,
        answer,
        rating,
        comment: note?.trim() || null,
        sources: sources.map((s) => ({
          sourceTag: s.sourceTag,
          chunkId: s.chunkId,
          citation: s.citation,
          jurisdiction: s.jurisdiction,
        })),
      }),
    });

    if (res.ok) {
      setRatingSaved(rating);
      setShowCorrectionBox(false);
      await loadQueue();
    }
  };

  const handleReviewItem = async (
    id: string,
    reviewStatus: "reviewed" | "resolved"
  ) => {
    setSavingId(id);
    try {
      const res = await fetch("/api/admin/feedback", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          id,
          reviewStatus,
          proposedCorrection: drafts[id] ?? "",
        }),
      });
      if (res.ok) {
        await loadQueue();
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Colonne gauche : Bac à sable Juriste */}
      <section className="rounded-2xl border border-[#E5D8C3] bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <MessageSquareText className="h-4 w-4 text-[#C68B22]" />
          <h2 className="font-serif text-lg font-bold text-[#261409]">
            Tester Baolex en direct
          </h2>
        </div>
        <p className="mt-1 text-xs text-[#7A614B]">
          Posez une question juridique comme un utilisateur, vérifiez les articles
          cités puis notez la réponse pour améliorer la qualité.
        </p>

        <form onSubmit={handleRunTest} className="mt-4 space-y-3">
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ex. : Quelle est la durée maximale de la période d'essai pour un cadre au Togo ?"
            className="w-full rounded-xl border border-[#DFD0B8] bg-[#FCF9F4] p-3 text-xs text-[#261409] focus:border-[#C68B22] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={testing || question.trim().length < 3}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C68B22] to-[#9E6A11] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
          >
            {testing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Poser la question test
          </button>
        </form>

        {testError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{testError}</p>
          </div>
        )}

        {(answer || testing) && (
          <div className="mt-5 rounded-xl border border-[#E5D8C3] bg-[#FCF9F4] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8A5A10]">
              Réponse de Baolex
            </p>
            <div className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#261409]">
              {answer || "Recherche des articles dans le corpus…"}
            </div>

            {sources.length > 0 && (
              <div className="mt-3 border-t border-[#E5D8C3] pt-2.5">
                <p className="text-[11px] font-semibold text-[#5C4330]">
                  Articles mobilisés ({sources.length}) :
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {sources.map((s) => (
                    <span
                      key={s.chunkId}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                        citedTags.includes(s.sourceTag)
                          ? "border-[#D49B35] bg-[#FDF5E3] text-[#7C4F0D]"
                          : "border-[#E5D8C3] bg-white text-[#7A614B]"
                      }`}
                    >
                      [{s.sourceTag}] {s.shortTitle} · {s.articleLabel}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {!testing && answer && (
              <div className="mt-4 border-t border-[#E5D8C3] pt-3">
                {ratingSaved ? (
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8A5A10]">
                    <CheckCircle2 className="h-4 w-4 text-[#C68B22]" />
                    Évaluation enregistrée dans la file de qualité !
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-[#5C4330]">
                        Votre verdict de juriste :
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSaveSandboxFeedback("useful")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6DBC8] bg-[#EEF4EE] px-3 py-1.5 text-xs font-semibold text-[#1F4D2E] hover:bg-[#DFEBDF]"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        Réponse exacte
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCorrectionBox(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                        À corriger
                      </button>
                    </div>

                    {showCorrectionBox && (
                      <div className="space-y-2 rounded-xl border border-[#DFD0B8] bg-white p-3">
                        <textarea
                          rows={2}
                          value={correctionNote}
                          onChange={(e) => setCorrectionNote(e.target.value)}
                          placeholder="Indiquez la bonne règle ou le numéro d'article exact que Baolex aurait dû citer…"
                          className="w-full rounded-lg border border-[#DFD0B8] p-2 text-xs text-[#261409] focus:border-[#C68B22] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void handleSaveSandboxFeedback(
                              "incorrect",
                              correctionNote
                            )
                          }
                          className="rounded-lg bg-[#261409] px-3 py-1.5 text-xs font-semibold text-[#FCF9F4] hover:bg-[#3B2110]"
                        >
                          Enregistrer cette correction
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Colonne droite : File de relecture des copies (F7) */}
      <section className="rounded-2xl border border-[#E5D8C3] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#C68B22]" />
            <h2 className="font-serif text-lg font-bold text-[#261409]">
              Copies à corriger &amp; Retours qualité
            </h2>
          </div>

          <div className="flex gap-1 rounded-lg bg-[#F5EEE2] p-0.5 text-[11px]">
            {(
              [
                { id: "pending", label: "À relire" },
                { id: "reviewed", label: "Relues" },
                { id: "resolved", label: "Résolues" },
                { id: "all", label: "Toutes" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-md px-2 py-1 font-semibold ${
                  filter === f.id
                    ? "bg-white text-[#261409] shadow-xs"
                    : "text-[#7A614B]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 max-h-[600px] space-y-3 overflow-y-auto pr-1">
          {loadingQueue ? (
            <div className="flex items-center justify-center py-10 text-xs text-[#7A614B]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#C68B22]" />
              Chargement des retours qualité…
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DFD0B8] bg-[#FCF9F4] p-6 text-center text-xs text-[#7A614B]">
              Aucune réponse dans cette catégorie pour le moment.
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#E5D8C3] bg-[#FCF9F4] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      item.rating === "incorrect"
                        ? "bg-red-100 text-red-800"
                        : "bg-[#EEF4EE] text-[#1F4D2E]"
                    }`}
                  >
                    {item.rating === "incorrect" ? "Signalée incorrecte" : "Utile"}
                  </span>
                  <span className="text-[10px] text-[#8C735B]">
                    {new Date(item.created_at).toLocaleDateString("fr-FR")}
                  </span>
                </div>

                <p className="mt-2 font-semibold text-[#261409]">
                  Q : {item.question_text}
                </p>
                <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-[#5C4330]">
                  R : {item.answer_text}
                </p>

                {item.comment && (
                  <p className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950">
                    <strong>Remarque :</strong> {item.comment}
                  </p>
                )}

                <div className="mt-2.5 space-y-2">
                  <textarea
                    rows={2}
                    value={drafts[item.id] ?? ""}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Correction du juriste (ex. : Citer l'art. 45 du Code du travail 2021)…"
                    className="w-full rounded-lg border border-[#DFD0B8] bg-white p-2 text-[11px] text-[#261409] focus:border-[#C68B22] focus:outline-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingId === item.id}
                      onClick={() => void handleReviewItem(item.id, "reviewed")}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DFD0B8] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4A3321] hover:bg-[#FDF5E3]"
                    >
                      <Check className="h-3 w-3" />
                      Marquer relue
                    </button>
                    <button
                      type="button"
                      disabled={savingId === item.id}
                      onClick={() => void handleReviewItem(item.id, "resolved")}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#261409] px-2.5 py-1 text-[11px] font-semibold text-[#FCF9F4] hover:bg-[#3B2110]"
                    >
                      {savingId === item.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3 text-[#E6B852]" />
                      )}
                      Résolue
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
