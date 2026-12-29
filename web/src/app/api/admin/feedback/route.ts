import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCorpusEditor } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase";

export const runtime = "nodejs";

const patchFeedbackSchema = z.object({
  id: z.string().uuid(),
  reviewStatus: z.enum(["pending", "reviewed", "resolved"]),
  proposedCorrection: z.string().trim().max(4000).optional().nullable(),
});

/**
 * GET /api/admin/feedback
 * File de relecture qualité (F7 / Section 16) pour les juristes et administrateurs.
 */
export async function GET(request: Request) {
  const auth = await requireCorpusEditor(request);
  if (!auth.ok) return auth.response;

  try {
    const url = new URL(request.url);
    const statusFilter = url.searchParams.get("status");

    const supabaseAdmin = getSupabaseAdminClient();
    let query = supabaseAdmin
      .from("feedback")
      .select(
        "id, question_text, answer_text, sources_snapshot, rating, comment, proposed_correction, review_status, created_at, updated_at"
      )
      .order("created_at", { ascending: false })
      .limit(50);

    if (
      statusFilter === "pending" ||
      statusFilter === "reviewed" ||
      statusFilter === "resolved"
    ) {
      query = query.eq("review_status", statusFilter);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json(
        { error: `Impossible de lire les retours qualité : ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      items: data ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erreur interne lors de la lecture des retours qualité.",
      },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/admin/feedback
 * Permet à un juriste d'annoter une réponse de Baolex, de proposer la bonne référence
 * et de marquer la fiche comme relue ou résolue.
 */
export async function PATCH(request: Request) {
  const auth = await requireCorpusEditor(request);
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await request.json();
    const parsed = patchFeedbackSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Données de correction invalides.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const supabaseAdmin = getSupabaseAdminClient();
    const { data, error } = await supabaseAdmin
      .from("feedback")
      .update({
        review_status: parsed.data.reviewStatus,
        proposed_correction: parsed.data.proposedCorrection ?? null,
        reviewed_by: auth.admin.id,
      })
      .eq("id", parsed.data.id)
      .select("id, review_status, proposed_correction, updated_at")
      .single();

    if (error) {
      return NextResponse.json(
        { error: `Impossible d'enregistrer la correction : ${error.message}` },
        { status: 500 }
      );
    }

    await supabaseAdmin.from("audit_logs").insert({
      actor_id: auth.admin.id,
      actor_email: auth.admin.email,
      action: "review_feedback",
      target_type: "feedback",
      target_id: parsed.data.id,
      details: {
        actorRole: auth.admin.role,
        reviewStatus: parsed.data.reviewStatus,
        hasCorrection: Boolean(parsed.data.proposedCorrection),
      },
    });

    return NextResponse.json({ updated: data });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erreur interne lors de l'enregistrement de la correction.",
      },
      { status: 500 }
    );
  }
}
