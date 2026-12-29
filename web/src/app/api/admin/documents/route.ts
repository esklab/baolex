import { NextResponse } from "next/server";
import { requireCorpusEditor } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase";

export const runtime = "nodejs";

/**
 * GET /api/admin/documents
 * Retourne l'inventaire des textes juridiques actuellement indexés dans Supabase.
 * Accessible aux administrateurs et juristes habilités (`app_metadata.role`).
 */
export async function GET(request: Request) {
  const auth = await requireCorpusEditor(request);
  if (!auth.ok) return auth.response;

  try {
    const supabaseAdmin = getSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.rpc("list_indexed_documents");

    if (error) {
      return NextResponse.json(
        { error: `Impossible de lister les documents : ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      adminEmail: auth.admin.email,
      userRole: auth.admin.role,
      documents: data ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erreur interne lors de la lecture du corpus.",
      },
      { status: 500 }
    );
  }
}
