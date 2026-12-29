import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCorpusEditor } from "@/lib/admin-auth";
import { embedLegalDocuments } from "@/lib/gemini";
import { getSupabaseAdminClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const maxDuration = 60;

const chunkSchema = z.object({
  chunkId: z.string().min(1),
  documentId: z.string().min(1),
  jurisdiction: z.enum(["TOGO", "OHADA", "UEMOA", "CEDEAO"]),
  normType: z.string(),
  hierarchyRank: z.number().int().min(1).max(5),
  documentTitle: z.string(),
  shortTitle: z.string(),
  referenceNumber: z.string().nullable(),
  adoptionDate: z.string().nullable(),
  sourceFile: z.string(),
  sourceUrl: z.string().nullable(),
  isTestFixture: z.boolean(),
  articleNumber: z.string(),
  articleLabel: z.string(),
  contextPath: z.string(),
  structuralContext: z.record(z.string(), z.string().nullable()),
  citation: z.string(),
  content: z.string().min(1),
  embeddingText: z.string().min(1),
  pageStart: z.number().int().nullable(),
  pageEnd: z.number().int().nullable(),
  charCount: z.number().int().min(1),
  partIndex: z.number().int().min(1),
  partTotal: z.number().int().min(1),
});

const batchSchema = z.object({
  documentId: z.string().min(1),
  originUrl: z.string().url().optional(),
  chunks: z.array(chunkSchema).min(1).max(40),
  isFinalBatch: z.boolean().default(false),
  totalChunksInDocument: z.number().int().min(1).optional(),
  auditSummary: z.record(z.string(), z.unknown()).optional(),
});

/**
 * POST /api/admin/ingest-batch
 * Vectorise et enregistre un petit paquet d'articles (20 à 30 max) pour alimenter
 * les gros Codes juridiques avec barre de progression et zéro risque de timeout Vercel.
 */
export async function POST(request: Request) {
  const auth = await requireCorpusEditor(request);
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await request.json();
    const parsed = batchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Lot d'articles invalide.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { documentId, originUrl, chunks, isFinalBatch, totalChunksInDocument, auditSummary } =
      parsed.data;

    // Sécurité : s'assurer que chaque chunk appartient bien au documentId déclaré
    if (chunks.some((c) => c.documentId !== documentId)) {
      return NextResponse.json(
        { error: "Incohérence d'identifiant document dans le lot." },
        { status: 400 }
      );
    }

    const vectors = await embedLegalDocuments(chunks.map((c) => c.embeddingText));
    const supabaseAdmin = getSupabaseAdminClient();

    const rows = chunks.map((c, idx) => ({
      chunk_id: c.chunkId,
      document_id: documentId,
      jurisdiction: c.jurisdiction,
      norm_type: c.normType,
      hierarchy_rank: c.hierarchyRank,
      document_title: c.documentTitle,
      short_title: c.shortTitle,
      reference_number: c.referenceNumber,
      adoption_date: c.adoptionDate,
      source_file: c.sourceFile,
      source_url: originUrl ?? c.sourceUrl,
      is_test_fixture: c.isTestFixture,
      article_number: c.articleNumber,
      article_label: c.articleLabel,
      context_path: c.contextPath,
      structural_context: c.structuralContext,
      citation: c.citation,
      content: c.content,
      embedding_text: c.embeddingText,
      page_start: c.pageStart,
      page_end: c.pageEnd,
      char_count: c.charCount,
      part_index: c.partIndex,
      part_total: c.partTotal,
      embedding: `[${vectors[idx].join(",")}]`,
    }));

    const { error: chunkErr } = await supabaseAdmin
      .from("legal_articles")
      .upsert(rows, { onConflict: "chunk_id" });

    if (chunkErr) {
      throw new Error(`Erreur insertion du lot : ${chunkErr.message}`);
    }

    if (isFinalBatch) {
      await supabaseAdmin.from("audit_logs").insert({
        actor_id: auth.admin.id,
        actor_email: auth.admin.email,
        action: "ingest_document",
        target_type: "source_document",
        target_id: documentId,
        details: {
          ...(auditSummary ?? {}),
          actorRole: auth.admin.role,
          indexedChunks: totalChunksInDocument ?? rows.length,
          mode: "progressive_batch",
        },
      });
    }

    return NextResponse.json({
      indexedInBatch: rows.length,
      documentId,
      isFinalBatch,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erreur lors de l'indexation de ce lot d'articles.",
      },
      { status: 500 }
    );
  }
}
