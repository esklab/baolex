import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { requireCorpusEditor } from "@/lib/admin-auth";
import { extractUploadPages } from "@/lib/extract-upload";
import { getGeminiConfig } from "@/lib/gemini";
import type { JuristSourcePresetId } from "@/lib/jurist-presets";
import { chunkLegalDocument } from "@/lib/legal-chunker";
import type { CorpusModule, Jurisdiction, LegalDomain } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

interface SuggestedMetadata {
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
}

function buildFallbackSuggestion(
  sourceFile: string,
  sampleText: string
): SuggestedMetadata {
  const cleanName = sourceFile
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
  const haystack = `${cleanName} ${sampleText.slice(0, 1500)}`.toLowerCase();

  const isOhada = /ohada|auscgie|audcg|aus\b|aupsrve|ccja|acte uniforme/.test(
    haystack
  );
  const isConvention = /convention collective/.test(haystack);
  const isJurisprudence = /arr[êe]t\s+n[°o]|ccja|cour commune|pourvoi/.test(
    haystack
  );
  const isTravail = /travail|salari[ée]|licenciement|convention collective/.test(
    haystack
  );

  let suggestedPreset: JuristSourcePresetId = "togo_officiel";
  if (isJurisprudence) suggestedPreset = "jurisprudence_lien";
  else if (isOhada) suggestedPreset = "ohada_officiel";
  else if (isConvention) suggestedPreset = "convention_togo";

  const loiMatch = sampleText.match(
    /(?:Loi|Ordonnance|D[ée]cret)\s+n[°o]\s*[\d-]+(?:\s+du\s+\d{1,2}\s+\w+\s+\d{4})?/i
  );

  return {
    title: cleanName || "Nouveau texte juridique",
    shortTitle: cleanName.slice(0, 60) || "Texte juridique",
    jurisdiction: isOhada ? "OHADA" : "TOGO",
    domain: isTravail ? "travail" : isOhada ? "affaires" : "autre",
    module: isJurisprudence ? "jurisprudence" : "legislation",
    normType: isJurisprudence
      ? "Arrêt CCJA / Jurisprudence"
      : isOhada
        ? "Acte uniforme OHADA"
        : isConvention
          ? "Convention collective"
          : "Loi / Code national togolais",
    referenceNumber: loiMatch ? loiMatch[0].trim() : "",
    adoptionDate: "",
    effectiveDate: "",
    suggestedPreset,
    aiAssisted: false,
  };
}

async function suggestMetadataWithGemini(
  sourceFile: string,
  firstPagesExcerpt: string,
  fallback: SuggestedMetadata
): Promise<SuggestedMetadata> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.startsWith("votre_") || firstPagesExcerpt.trim().length < 40) {
    return fallback;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const { chatModel } = getGeminiConfig();

    const prompt = `Tu es un assistant bibliothécaire juridique (droit OHADA et droit togolais).
Lis cet extrait des premières pages d'un document nommé "${sourceFile}" et extrais uniquement ses métadonnées factuelles au format JSON strict.
N'invente aucune date ni numéro qui ne figure pas dans l'extrait (laisse "" si absent).

Format JSON attendu :
{
  "title": "Intitulé officiel complet en français",
  "shortTitle": "Nom court clair pour les citations (ex: Code du travail togolais 2021, AUSCGIE)",
  "jurisdiction": "TOGO" | "OHADA" | "UEMOA" | "CEDEAO",
  "domain": "affaires" | "travail" | "autre",
  "module": "legislation" | "jurisprudence",
  "normType": "Acte uniforme OHADA" | "Loi / Code national togolais" | "Constitution" | "Convention collective" | "Arrêt CCJA / Jurisprudence" | "Décret / Arrêté",
  "referenceNumber": "Ex: Loi n° 2021-012 ou vide",
  "adoptionDate": "AAAA-MM-JJ ou vide",
  "effectiveDate": "AAAA-MM-JJ ou vide",
  "suggestedPreset": "togo_officiel" | "ohada_officiel" | "convention_togo" | "jurisprudence_lien"
}

Extrait du document :
---
${firstPagesExcerpt.slice(0, 4500)}
---`;

    const response = await ai.models.generateContent({
      model: chatModel,
      contents: prompt,
      config: {
        temperature: 0.0,
        responseMimeType: "application/json",
      },
    });

    const rawJson = (response.text ?? "").trim();
    const parsed = JSON.parse(rawJson) as Partial<SuggestedMetadata>;

    const validJur = ["TOGO", "OHADA", "UEMOA", "CEDEAO"].includes(
      String(parsed.jurisdiction)
    )
      ? (parsed.jurisdiction as Jurisdiction)
      : fallback.jurisdiction;

    const validDom = ["affaires", "travail", "autre"].includes(
      String(parsed.domain)
    )
      ? (parsed.domain as LegalDomain)
      : fallback.domain;

    const validMod = ["legislation", "jurisprudence"].includes(
      String(parsed.module)
    )
      ? (parsed.module as CorpusModule)
      : fallback.module;

    const validPreset = [
      "togo_officiel",
      "ohada_officiel",
      "convention_togo",
      "jurisprudence_lien",
    ].includes(String(parsed.suggestedPreset))
      ? (parsed.suggestedPreset as JuristSourcePresetId)
      : fallback.suggestedPreset;

    const isoDate = (v: unknown) =>
      typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim())
        ? v.trim()
        : "";

    return {
      title:
        typeof parsed.title === "string" && parsed.title.trim().length >= 3
          ? parsed.title.trim().slice(0, 280)
          : fallback.title,
      shortTitle:
        typeof parsed.shortTitle === "string" && parsed.shortTitle.trim().length >= 2
          ? parsed.shortTitle.trim().slice(0, 120)
          : fallback.shortTitle,
      jurisdiction: validJur,
      domain: validDom,
      module: validMod,
      normType:
        typeof parsed.normType === "string" && parsed.normType.trim().length >= 2
          ? parsed.normType.trim().slice(0, 100)
          : fallback.normType,
      referenceNumber:
        typeof parsed.referenceNumber === "string"
          ? parsed.referenceNumber.trim().slice(0, 100)
          : fallback.referenceNumber,
      adoptionDate: isoDate(parsed.adoptionDate),
      effectiveDate: isoDate(parsed.effectiveDate),
      suggestedPreset: validPreset,
      aiAssisted: true,
    };
  } catch {
    return fallback;
  }
}

/**
 * POST /api/admin/analyze-file
 * Lit un fichier juridique (.pdf, .docx, .txt, .md), compte immédiatement les articles,
 * détecte les PDF scannés / filigranes tiers et pré-remplit automatiquement la fiche pour le juriste.
 */
export async function POST(request: Request) {
  const auth = await requireCorpusEditor(request);
  if (!auth.ok) return auth.response;

  try {
    const form = await request.formData();
    const fileEntry = form.get("file");
    const file = fileEntry instanceof File ? fileEntry : null;
    const rawText = String(form.get("rawText") ?? "");

    const extracted = await extractUploadPages(file, rawText);
    const firstPagesExcerpt = extracted.pages
      .slice(0, 3)
      .map((p) => p.text)
      .join("\n");

    const fallback = buildFallbackSuggestion(
      extracted.sourceFile,
      firstPagesExcerpt
    );

    const suggested = extracted.isScannedPdf
      ? fallback
      : await suggestMetadataWithGemini(
          extracted.sourceFile,
          firstPagesExcerpt,
          fallback
        );

    const previewChunked = extracted.isScannedPdf
      ? { totalArticles: 0, chunks: [], warnings: [] }
      : chunkLegalDocument(extracted.pages, {
          title: suggested.title,
          shortTitle: suggested.shortTitle,
          jurisdiction: suggested.jurisdiction,
          normType: suggested.normType,
          hierarchyRank: suggested.jurisdiction === "OHADA" ? 1 : 2,
          referenceNumber: suggested.referenceNumber || null,
          adoptionDate: suggested.adoptionDate || null,
          sourceFile: extracted.sourceFile,
        });

    const firstArticle = previewChunked.chunks[0]?.articleLabel ?? null;
    const lastArticle =
      previewChunked.chunks[previewChunked.chunks.length - 1]?.articleLabel ??
      null;

    return NextResponse.json({
      sourceFile: extracted.sourceFile,
      suggested,
      stats: {
        pageCount: extracted.pageCount,
        totalChars: extracted.totalChars,
        totalArticles: previewChunked.totalArticles,
        totalChunks: previewChunked.chunks.length,
        firstArticle,
        lastArticle,
        isScannedPdf: extracted.isScannedPdf,
        thirdPartyWatermark: extracted.thirdPartyWatermark,
      },
      previewChunks: previewChunked.chunks.slice(0, 6).map((c) => ({
        chunkId: c.chunkId,
        articleLabel: c.articleLabel,
        contextPath: c.contextPath,
        citation: c.citation,
        charCount: c.charCount,
        excerpt: c.content.slice(0, 220) + (c.content.length > 220 ? "…" : ""),
      })),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Impossible d'analyser ce document.",
      },
      { status: 400 }
    );
  }
}
