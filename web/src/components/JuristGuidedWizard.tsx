"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  FileWarning,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  JURIST_SOURCE_PRESETS,
  type JuristSourcePreset,
  type JuristSourcePresetId,
} from "@/lib/jurist-presets";
import type { ChunkedArticleDraft } from "@/lib/legal-chunker";
import type {
  AccessMode,
  AcquisitionMode,
  CorpusModule,
  DocumentStatus,
  Jurisdiction,
  LegalDomain,
} from "@/lib/types";
import { JurisdictionBadge } from "./JurisdictionBadge";

interface AnalyzeResponse {
  sourceFile: string;
  suggested: {
    title: string;
    shortTitle: string;
    jurisdiction: Jurisdiction;
    domain: LegalDomain;
    module: CorpusModule;
    normType: string;
    referenceNumber: string;
    adoptionDate: string;
    effectiveDate: string;
    suggestedPreset: JuristSourcePresetId;
    aiAssisted: boolean;
  };
  stats: {
    pageCount: number;
    totalChars: number;
    totalArticles: number;
    totalChunks: number;
    firstArticle: string | null;
    lastArticle: string | null;
    isScannedPdf: boolean;
    thirdPartyWatermark: string | null;
  };
  previewChunks: Array<{
    chunkId: string;
    articleLabel: string;
    contextPath: string;
    citation: string;
    charCount: number;
    excerpt: string;
  }>;
}

interface PreparedPayload {
  documentId: string;
  originUrl: string;
  totalArticles: number;
  totalChunks: number;
  warnings: string[];
  auditSummary: Record<string, unknown>;
  chunks: ChunkedArticleDraft[];
}

interface JuristGuidedWizardProps {
  accessToken: string;
  userEmail: string;
  onIndexedSuccess: () => Promise<void>;
  onGoToTestTab: (suggestedQuestion?: string) => void;
}

const TODAY_ISO = new Date().toISOString().slice(0, 10);
const BATCH_SIZE = 25;

export function JuristGuidedWizard({
  accessToken,
  userEmail,
  onIndexedSuccess,
  onGoToTestTab,
}: JuristGuidedWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Étape 1 : fichier ou texte
  const [inputMode, setInputMode] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);

  // Étape 2 : fiche pré-remplie + preset 1 clic
  const [selectedPresetId, setSelectedPresetId] =
    useState<JuristSourcePresetId>("togo_officiel");
  const [title, setTitle] = useState("");
  const [shortTitle, setShortTitle] = useState("");
  const [jurisdiction, setJurisdiction] = useState<Jurisdiction>("TOGO");
  const [domain, setDomain] = useState<LegalDomain>("travail");
  const [corpusModule, setCorpusModule] = useState<CorpusModule>("legislation");
  const [normType, setNormType] = useState("Loi / Code national togolais");
  const [hierarchyRank, setHierarchyRank] = useState(2);
  const [referenceNumber, setReferenceNumber] = useState("");
  const [adoptionDate, setAdoptionDate] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [status, setStatus] = useState<DocumentStatus>("en_vigueur");
  const [accessMode, setAccessMode] = useState<AccessMode>("full_text");

  // F15 pré-rempli par le preset (modifiable dans le tiroir optionnel)
  const [showRegisterDetails, setShowRegisterDetails] = useState(false);
  const [originName, setOriginName] = useState(JURIST_SOURCE_PRESETS[0].originName);
  const [originUrl, setOriginUrl] = useState(JURIST_SOURCE_PRESETS[0].originUrl);
  const [collectedAt, setCollectedAt] = useState(TODAY_ISO);
  const [acquisitionMode, setAcquisitionMode] = useState<AcquisitionMode>(
    JURIST_SOURCE_PRESETS[0].acquisitionMode
  );
  const [rightsHolder, setRightsHolder] = useState(
    JURIST_SOURCE_PRESETS[0].rightsHolder
  );
  const [usageTerms, setUsageTerms] = useState(JURIST_SOURCE_PRESETS[0].usageTerms);
  const [authorizationProof, setAuthorizationProof] = useState(
    JURIST_SOURCE_PRESETS[0].authorizationProof
  );
  const [verifiedBy, setVerifiedBy] = useState(userEmail || "Juriste Baolex");

  // Étape 3 : apprentissage progressif par paquets
  const [indexing, setIndexing] = useState(false);
  const [progressDone, setProgressDone] = useState(0);
  const [progressTotal, setProgressTotal] = useState(0);
  const [preparedState, setPreparedState] = useState<PreparedPayload | null>(null);
  const [resumeFromIndex, setResumeFromIndex] = useState(0);
  const [completedDocTitle, setCompletedDocTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (preset: JuristSourcePreset, preserveDetectedDomain = false) => {
    setSelectedPresetId(preset.id);
    setJurisdiction(preset.jurisdiction);
    if (!preserveDetectedDomain) setDomain(preset.domain);
    setCorpusModule(preset.module);
    setNormType(preset.normType);
    setHierarchyRank(preset.hierarchyRank);
    setAccessMode(preset.accessMode);
    setOriginName(preset.originName);
    setOriginUrl(preset.originUrl);
    setAcquisitionMode(preset.acquisitionMode);
    setRightsHolder(preset.rightsHolder);
    setUsageTerms(preset.usageTerms);
    setAuthorizationProof(preset.authorizationProof);
  };

  const runAnalysis = async (pickedFile: File | null, pastedText: string) => {
    setError(null);
    setAnalyzing(true);
    setCompletedDocTitle(null);
    setPreparedState(null);
    setResumeFromIndex(0);

    try {
      const formData = new FormData();
      if (pickedFile) {
        formData.append("file", pickedFile);
      } else {
        formData.append("rawText", pastedText);
      }

      const res = await fetch("/api/admin/analyze-file", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Impossible de lire ce document.");
      }

      const result = data as AnalyzeResponse;
      setAnalysis(result);

      // Applique le preset F15 recommandé puis affine avec ce que l'IA a lu en page 1
      const matchedPreset =
        JURIST_SOURCE_PRESETS.find((p) => p.id === result.suggested.suggestedPreset) ??
        JURIST_SOURCE_PRESETS[0];
      applyPreset(matchedPreset, false);

      setTitle(result.suggested.title);
      setShortTitle(result.suggested.shortTitle);
      setJurisdiction(result.suggested.jurisdiction);
      setDomain(result.suggested.domain);
      setCorpusModule(result.suggested.module);
      setNormType(result.suggested.normType);
      setReferenceNumber(result.suggested.referenceNumber);
      setAdoptionDate(result.suggested.adoptionDate);
      setEffectiveDate(result.suggested.effectiveDate);
      setVerifiedBy(userEmail || "Juriste Baolex");

      // Si le document est lisible (non scanné), passe directement à l'étape 2
      if (!result.stats.isScannedPdf) {
        setStep(2);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erreur lors de l'analyse du fichier."
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileSelected = (picked: File | null) => {
    if (!picked) return;
    setFile(picked);
    setInputMode("file");
    void runAnalysis(picked, "");
  };

  const sendBatchesFrom = async (payload: PreparedPayload, startIndex: number) => {
    setIndexing(true);
    setError(null);
    setProgressTotal(payload.chunks.length);
    setProgressDone(startIndex);

    try {
      for (let i = startIndex; i < payload.chunks.length; i += BATCH_SIZE) {
        const slice = payload.chunks.slice(i, i + BATCH_SIZE);
        const isFinalBatch = i + slice.length >= payload.chunks.length;

        const res = await fetch("/api/admin/ingest-batch", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            documentId: payload.documentId,
            originUrl: payload.originUrl,
            chunks: slice,
            isFinalBatch,
            totalChunksInDocument: payload.chunks.length,
            auditSummary: isFinalBatch ? payload.auditSummary : undefined,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          setResumeFromIndex(i);
          throw new Error(
            data.error ||
              `Pause à l'article ${i + 1} : vous pouvez cliquer sur « Reprendre » sans tout recommencer.`
          );
        }

        setProgressDone(i + slice.length);
        setResumeFromIndex(i + slice.length);
      }

      setCompletedDocTitle(shortTitle || title);
      setPreparedState(null);
      await onIndexedSuccess();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Connexion interrompue pendant l'apprentissage."
      );
    } finally {
      setIndexing(false);
    }
  };

  const handleStartLearning = async () => {
    setError(null);
    setCompletedDocTitle(null);

    // Si une reprise est en cours, on reprend exactement au lot interrompu
    if (preparedState && resumeFromIndex < preparedState.chunks.length) {
      await sendBatchesFrom(preparedState, resumeFromIndex);
      return;
    }

    setIndexing(true);
    setProgressDone(0);
    setProgressTotal(0);

    try {
      const formData = new FormData();
      if (inputMode === "file" && file) {
        formData.append("file", file);
      } else {
        formData.append("rawText", rawText);
      }

      formData.append("title", title.trim());
      if (shortTitle.trim()) formData.append("shortTitle", shortTitle.trim());
      formData.append("jurisdiction", jurisdiction);
      formData.append("domain", domain);
      formData.append("module", corpusModule);
      formData.append("normType", normType);
      formData.append("hierarchyRank", String(hierarchyRank));
      if (referenceNumber.trim()) {
        formData.append("referenceNumber", referenceNumber.trim());
      }
      if (adoptionDate.trim()) formData.append("adoptionDate", adoptionDate.trim());
      if (effectiveDate.trim()) {
        formData.append("effectiveDate", effectiveDate.trim());
      }
      formData.append("status", status);
      formData.append("versionLabel", "v1");
      formData.append("accessMode", accessMode);
      formData.append("isActive", "true");
      formData.append("isTestFixture", "false");
      formData.append("prepareOnly", "true");

      // Registre des sources F15
      formData.append("originName", originName.trim());
      formData.append("originUrl", originUrl.trim());
      formData.append("collectedAt", collectedAt);
      formData.append("acquisitionMode", acquisitionMode);
      formData.append("rightsHolder", rightsHolder.trim());
      formData.append("usageTerms", usageTerms.trim());
      formData.append("authorizationProof", authorizationProof.trim());
      formData.append("verifiedBy", verifiedBy.trim() || userEmail);
      formData.append("verifiedAt", TODAY_ISO);

      const prepRes = await fetch("/api/admin/ingest", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      });

      const prepData = await prepRes.json();
      if (!prepRes.ok) {
        throw new Error(
          prepData.error || "Vérifiez la fiche avant de lancer l'apprentissage."
        );
      }

      const payload = prepData as PreparedPayload;
      setPreparedState(payload);
      setResumeFromIndex(0);
      await sendBatchesFrom(payload, 0);
    } catch (err) {
      setIndexing(false);
      setError(
        err instanceof Error ? err.message : "Échec de la préparation du texte."
      );
    }
  };

  const resetWizard = () => {
    setStep(1);
    setFile(null);
    setRawText("");
    setAnalysis(null);
    setPreparedState(null);
    setResumeFromIndex(0);
    setProgressDone(0);
    setProgressTotal(0);
    setCompletedDocTitle(null);
    setError(null);
  };

  const progressPct =
    progressTotal > 0 ? Math.min(100, Math.round((progressDone / progressTotal) * 100)) : 0;

  return (
    <div className="rounded-2xl border border-[#E5D8C3] bg-white p-5 shadow-sm sm:p-7">
      {/* En-tête + Barre d'étapes 1 -> 2 -> 3 */}
      <div className="flex flex-col gap-4 border-b border-[#EFE6D8] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D49B35]/40 bg-[#FDF5E3] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A5A10]">
            <Sparkles className="h-3 w-3 text-[#C68B22]" />
            Mode Juriste Guidé · Zéro technique
          </span>
          <h2 className="mt-2 font-serif text-xl font-bold text-[#261409]">
            Apprendre un nouveau texte à Baolex
          </h2>
          <p className="mt-0.5 text-xs text-[#7A614B]">
            Déposez simplement votre PDF ou document Word : Baolex lit la première
            page, découpe les articles et pré-remplit la fiche légale.
          </p>
        </div>

        <ol className="flex items-center gap-2 text-xs">
          {[
            { n: 1 as const, label: "1. Déposer" },
            { n: 2 as const, label: "2. Fiche" },
            { n: 3 as const, label: "3. Apprendre" },
          ].map((item) => {
            const isCurrent = step === item.n;
            const isDone = step > item.n || Boolean(completedDocTitle);
            return (
              <li key={item.n}>
                <button
                  type="button"
                  disabled={item.n > step && !analysis}
                  onClick={() => {
                    if (item.n <= step || analysis) setStep(item.n);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold transition-colors ${
                    isCurrent
                      ? "bg-[#261409] text-[#FCF9F4]"
                      : isDone
                        ? "bg-[#FDF5E3] text-[#8A5A10]"
                        : "bg-[#F5EEE2] text-[#8C735B] disabled:opacity-60"
                  }`}
                >
                  {isDone && !isCurrent && <Check className="h-3 w-3 text-[#C68B22]" />}
                  {item.label}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <p>{error}</p>
        </div>
      )}

      {/* ================================================================= */}
      {/* ÉTAPE 1 : DÉPOSER LE DOCUMENT                                     */}
      {/* ================================================================= */}
      {step === 1 && (
        <div className="mt-6 space-y-5">
          <div className="flex gap-2 rounded-xl bg-[#F5EEE2] p-1">
            <button
              type="button"
              onClick={() => setInputMode("file")}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                inputMode === "file"
                  ? "bg-white text-[#261409] shadow-xs"
                  : "text-[#7A614B]"
              }`}
            >
              Déposer un fichier (PDF ou Word .docx)
            </button>
            <button
              type="button"
              onClick={() => setInputMode("text")}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                inputMode === "text"
                  ? "bg-white text-[#261409] shadow-xs"
                  : "text-[#7A614B]"
              }`}
            >
              Coller un texte ou un résumé de décision
            </button>
          </div>

          {inputMode === "file" ? (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0] ?? null;
                handleFileSelected(dropped);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-all ${
                isDragging
                  ? "border-[#C68B22] bg-[#FDF5E3]"
                  : "border-[#DFD0B8] bg-[#FCF9F4] hover:border-[#C68B22] hover:bg-[#FDF5E3]/60"
              }`}
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-10 w-10 animate-spin text-[#C68B22]" />
                  <p className="mt-3 font-serif text-base font-bold text-[#261409]">
                    Lecture de votre document en cours…
                  </p>
                  <p className="mt-1 text-xs text-[#7A614B]">
                    Baolex compte les articles et prépare automatiquement la fiche
                    juridique.
                  </p>
                </>
              ) : (
                <>
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FDF5E3] text-[#B47C1A] shadow-xs">
                    <Upload className="h-7 w-7" />
                  </div>
                  <p className="mt-4 font-serif text-base font-bold text-[#261409]">
                    {file
                      ? file.name
                      : "Glissez-déposez votre document juridique ici"}
                  </p>
                  <p className="mt-1 text-xs text-[#7A614B]">
                    ou cliquez pour parcourir votre ordinateur · Formats acceptés :{" "}
                    <strong>PDF (.pdf)</strong>, <strong>Word (.docx)</strong>,{" "}
                    <strong>Texte (.txt)</strong> (max 15 Mo)
                  </p>
                </>
              )}
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                className="hidden"
                disabled={analyzing}
                onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
              />
            </label>
          ) : (
            <div className="space-y-3">
              <textarea
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Collez ici les articles d'une loi, une convention collective, ou une courte notice de jurisprudence CCJA…"
                className="w-full rounded-xl border border-[#DFD0B8] bg-[#FCF9F4] p-3.5 text-xs leading-relaxed text-[#261409] focus:border-[#C68B22] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                disabled={analyzing || rawText.trim().length < 20}
                onClick={() => void runAnalysis(null, rawText)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C68B22] to-[#9E6A11] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Analyser ce texte et préparer la fiche
              </button>
            </div>
          )}

          {/* Alerte claire si PDF scanné détecté */}
          {analysis?.stats.isScannedPdf && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <FileWarning className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div className="space-y-1.5">
                  <p className="font-bold text-amber-950">
                    Ce PDF est une image scannée ({analysis.stats.pageCount} pages
                    sans texte sélectionnable)
                  </p>
                  <p className="leading-relaxed">
                    Baolex ne peut pas encore lire directement les scans photo dans
                    le navigateur. Deux solutions très simples :
                  </p>
                  <ul className="list-disc space-y-1 pl-4">
                    <li>
                      Déposez plutôt la <strong>version Word (.docx)</strong> ou un
                      PDF officiel numérique, <strong>ou</strong>
                    </li>
                    <li>
                      Transmettez ce fichier à l&apos;équipe technique pour un
                      passage OCR automatique (script{" "}
                      <code>ocr_pdf_gemini.py</code>) puis réimportez le{" "}
                      <code>.txt</code> propre ici.
                    </li>
                  </ul>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const preset = JURIST_SOURCE_PRESETS.find(
                          (p) => p.id === "jurisprudence_lien"
                        )!;
                        applyPreset(preset);
                        setStep(2);
                      }}
                      className="text-[11px] font-semibold text-amber-900 underline"
                    >
                      Ou référencer ce document en mode « Lien uniquement » (sans
                      texte intégral) →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* ÉTAPE 2 : VÉRIFIER LA FICHE PRÉ-REMPLIE + ORIGINE EN 1 CLIC       */}
      {/* ================================================================= */}
      {step === 2 && (
        <div className="mt-6 space-y-6">
          {/* Bandeau de résultat de l'analyse automatique */}
          {analysis && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D49B35]/40 bg-[#FDF5E3] px-4 py-3 text-xs text-[#7C4F0D]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#C68B22]" />
                <span>
                  <strong>{analysis.sourceFile}</strong> lu avec succès :{" "}
                  <strong>{analysis.stats.totalArticles} article(s)</strong>{" "}
                  détecté(s)
                  {analysis.stats.firstArticle && analysis.stats.lastArticle
                    ? ` (${analysis.stats.firstArticle} → ${analysis.stats.lastArticle})`
                    : ""}
                  {analysis.suggested.aiAssisted
                    ? " · Fiche pré-remplie par IA"
                    : ""}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-[11px] font-semibold underline hover:text-[#261409]"
              >
                Changer de fichier
              </button>
            </div>
          )}

          {/* Alerte F15 si filigrane tiers repéré */}
          {analysis?.stats.thirdPartyWatermark && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p>
                <strong>Vérification des droits (F15) :</strong> ce PDF contient
                la mention <strong>{analysis.stats.thirdPartyWatermark}</strong>.
                Avant toute mise en ligne publique, privilégiez la version du
                Journal Officiel ou sélectionnez le mode{" "}
                <strong>« Jurisprudence / Lien uniquement »</strong> ci-dessous.
              </p>
            </div>
          )}

          {/* 1. Choix en 1 clic de l'origine officielle (remplit F15 automatiquement) */}
          <div>
            <h3 className="font-serif text-sm font-bold text-[#261409]">
              D&apos;où provient ce texte ? (1 clic remplit le registre légal F15)
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {JURIST_SOURCE_PRESETS.map((preset) => {
                const selected = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`flex flex-col rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? "border-[#C68B22] bg-[#FDF5E3] ring-2 ring-[#E6B852]/35"
                        : "border-[#E5D8C3] bg-[#FCF9F4] hover:border-[#D49B35]"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#261409]">
                        {preset.title}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          preset.accessMode === "link_only"
                            ? "bg-sky-100 text-sky-900"
                            : "bg-white text-[#8A5A10]"
                        }`}
                      >
                        {preset.badge}
                      </span>
                    </div>
                    <span className="mt-1 text-[11px] leading-snug text-[#7A614B]">
                      {preset.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Les 5 informations essentielles (déjà pré-remplies !) */}
          <div className="rounded-xl border border-[#E5D8C3] bg-[#FCF9F4] p-4">
            <h3 className="font-serif text-sm font-bold text-[#261409]">
              Vérifiez ces 5 informations clés
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#4A3321]">
                  Nom officiel du texte *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex. : Loi n° 2021-012 portant Code du travail de la République Togolaise"
                  className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-3 py-2 text-xs text-[#261409] focus:border-[#C68B22] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A3321]">
                  Nom court (affiché dans les citations) *
                </label>
                <input
                  type="text"
                  value={shortTitle}
                  onChange={(e) => setShortTitle(e.target.value)}
                  placeholder="Ex. : Code du travail togolais (2021)"
                  className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-3 py-2 text-xs text-[#261409] focus:border-[#C68B22] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A3321]">
                  Numéro de loi / référence officielle
                </label>
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="Ex. : Loi n° 2021-012"
                  className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-3 py-2 text-xs text-[#261409] focus:border-[#C68B22] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A3321]">
                  Domaine juridique
                </label>
                <select
                  value={domain}
                  onChange={(e) => setDomain(e.target.value as LegalDomain)}
                  className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-3 py-2 text-xs text-[#261409]"
                >
                  <option value="travail">Droit du travail (Togo)</option>
                  <option value="affaires">Droit des affaires (OHADA)</option>
                  <option value="autre">Autre domaine (Constitution, Procédure, Foncier…)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A3321]">
                  Statut juridique actuel *
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as DocumentStatus)}
                  className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-3 py-2 text-xs text-[#261409]"
                >
                  <option value="en_vigueur">En vigueur</option>
                  <option value="modifie">Modifié (partiellement révisé)</option>
                  <option value="abroge">Abrogé (archive historique)</option>
                  <option value="en_attente_verification">
                    En attente de vérification juridique
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A3321]">
                  Date d&apos;adoption (facultatif)
                </label>
                <input
                  type="date"
                  value={adoptionDate}
                  onChange={(e) => setAdoptionDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-3 py-2 text-xs text-[#261409]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A3321]">
                  Lien officiel de la source (registre F15) *
                </label>
                <input
                  type="url"
                  value={originUrl}
                  onChange={(e) => setOriginUrl(e.target.value)}
                  placeholder="https://jo.gouv.tg/ ou https://www.ohada.org/"
                  className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-3 py-2 text-xs text-[#261409]"
                />
              </div>
            </div>

            {accessMode === "link_only" && (
              <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950">
                <p className="font-semibold">
                  Mode renvoi par lien uniquement (F14) activé
                </p>
                <p className="mt-1 text-[11px]">
                  Aucun texte intégral ne sera copié. Baolex indexera uniquement la
                  référence, une courte notice descriptive (≤ 280 car.) et le lien
                  officiel ci-dessus.
                </p>
              </div>
            )}

            {/* Tiroir discret pour les détails F15 déjà remplis */}
            <button
              type="button"
              onClick={() => setShowRegisterDetails((v) => !v)}
              className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#8A5A10] hover:underline"
            >
              {showRegisterDetails ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              {showRegisterDetails
                ? "Masquer les détails du registre des sources (F15)"
                : "Voir ou personnaliser la fiche complète du registre F15 (déjà pré-remplie)"}
            </button>

            {showRegisterDetails && (
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#E5D8C3] pt-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#5C4330]">
                    Organisme / Origine
                  </label>
                  <input
                    type="text"
                    value={originName}
                    onChange={(e) => setOriginName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5C4330]">
                    Titulaire des droits
                  </label>
                  <input
                    type="text"
                    value={rightsHolder}
                    onChange={(e) => setRightsHolder(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5C4330]">
                    Vérifié par (juriste)
                  </label>
                  <input
                    type="text"
                    value={verifiedBy}
                    onChange={(e) => setVerifiedBy(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5C4330]">
                    Date de collecte
                  </label>
                  <input
                    type="date"
                    value={collectedAt}
                    onChange={(e) => setCollectedAt(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-[#5C4330]">
                    Preuve d&apos;autorisation / origine légale
                  </label>
                  <input
                    type="text"
                    value={authorizationProof}
                    onChange={(e) => setAuthorizationProof(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D8C3] bg-white px-4 py-2.5 text-xs font-semibold text-[#4A3321] hover:bg-[#F5EEE2]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Retour
            </button>
            <button
              type="button"
              disabled={title.trim().length < 3 || !originUrl.startsWith("http")}
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#261409] px-5 py-2.5 text-xs font-semibold text-[#FCF9F4] hover:bg-[#3B2110] disabled:opacity-40"
            >
              Vérifier les articles reconnus
              <ArrowRight className="h-3.5 w-3.5 text-[#E6B852]" />
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ÉTAPE 3 : APERÇU & APPRENTISSAGE PROGRESSIF                       */}
      {/* ================================================================= */}
      {step === 3 && (
        <div className="mt-6 space-y-5">
          {completedDocTitle ? (
            <div className="rounded-2xl border border-[#D49B35]/50 bg-[#FDF5E3] p-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#261409] text-[#E6B852]">
                <BookOpenCheck className="h-6 w-6" />
              </div>
              <h3 className="mt-4 font-serif text-lg font-bold text-[#261409]">
                Baolex a appris « {completedDocTitle} » !
              </h3>
              <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-[#5C4330]">
                {progressTotal} passage(s) juridique(s) ont été indexés et reliés au
                registre des sources (F15). Vous pouvez dès maintenant tester
                Baolex sur ce texte.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onGoToTestTab(
                      `Quelles sont les principales dispositions de ${completedDocTitle} ?`
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C68B22] to-[#9E6A11] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95"
                >
                  <Sparkles className="h-4 w-4" />
                  Tester Baolex sur ce texte →
                </button>
                <button
                  type="button"
                  onClick={resetWizard}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD0B8] bg-white px-4 py-2.5 text-xs font-semibold text-[#4A3321] hover:bg-[#FCF9F4]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Ajouter un autre document
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Récapitulatif lisible */}
              <div className="rounded-xl border border-[#E5D8C3] bg-[#FCF9F4] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <JurisdictionBadge jurisdiction={jurisdiction} />
                  <span className="rounded-md border border-[#E5D8C3] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#4A3321]">
                    {accessMode === "link_only"
                      ? "Renvoi par lien (F14)"
                      : `${analysis?.stats.totalArticles ?? "?"} article(s) détecté(s)`}
                  </span>
                  <span className="rounded-md bg-[#FDF5E3] px-2 py-0.5 text-[11px] font-semibold text-[#8A5A10]">
                    {status === "en_vigueur"
                      ? "En vigueur"
                      : status === "modifie"
                        ? "Modifié"
                        : status === "abroge"
                          ? "Abrogé"
                          : "À vérifier"}
                  </span>
                </div>
                <h3 className="mt-2.5 font-serif text-base font-bold text-[#261409]">
                  {title}
                </h3>
                <p className="mt-1 text-xs text-[#7A614B]">
                  {referenceNumber ? `${referenceNumber} · ` : ""}
                  Source : {originName}
                </p>
              </div>

              {/* Aperçu de quelques articles pour contrôle visuel humain */}
              {accessMode === "full_text" &&
                analysis &&
                analysis.previewChunks.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-[#4A3321]">
                      Aperçu rapide du découpage ({analysis.stats.firstArticle} →{" "}
                      {analysis.stats.lastArticle}) :
                    </p>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {analysis.previewChunks.slice(0, 4).map((c) => (
                        <div
                          key={c.chunkId}
                          className="rounded-xl border border-[#E5D8C3] bg-white p-3 text-xs"
                        >
                          <div className="flex items-center gap-1.5 font-bold text-[#261409]">
                            <FileText className="h-3.5 w-3.5 text-[#C68B22]" />
                            {c.articleLabel}
                          </div>
                          {c.contextPath && (
                            <p className="mt-0.5 truncate text-[10px] text-[#8C735B]">
                              {c.contextPath}
                            </p>
                          )}
                          <p className="mt-1.5 line-clamp-3 text-[11px] leading-relaxed text-[#5C4330]">
                            {c.excerpt}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Barre de progression anti-timeout Vercel */}
              {(indexing || progressTotal > 0) && (
                <div className="rounded-xl border border-[#D49B35]/40 bg-[#FDF5E3] p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#7C4F0D]">
                    <span className="inline-flex items-center gap-2">
                      {indexing && (
                        <Loader2 className="h-4 w-4 animate-spin text-[#C68B22]" />
                      )}
                      {progressTotal > 0
                        ? `Apprentissage en cours : ${progressDone} / ${progressTotal} passages (${progressPct} %)`
                        : "Préparation du registre des sources et découpage…"}
                    </span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EFE0BD]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#C68B22] to-[#E6B852] transition-all duration-300"
                      style={{ width: `${Math.max(5, progressPct)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] text-[#7A614B]">
                    Gardez cet onglet ouvert quelques secondes : les articles sont
                    envoyés par petits lots sécurisés.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={indexing}
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D8C3] bg-white px-4 py-2.5 text-xs font-semibold text-[#4A3321] hover:bg-[#F5EEE2] disabled:opacity-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Modifier la fiche
                </button>

                <button
                  type="button"
                  disabled={indexing}
                  onClick={() => void handleStartLearning()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C68B22] to-[#9E6A11] px-6 py-3 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
                >
                  {indexing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Apprentissage en cours…
                    </>
                  ) : preparedState && resumeFromIndex > 0 ? (
                    <>
                      <RotateCcw className="h-4 w-4" />
                      Reprendre l&apos;apprentissage ({resumeFromIndex}/
                      {preparedState.chunks.length})
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Apprendre ce texte à Baolex
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
