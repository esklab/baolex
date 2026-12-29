import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "./supabase";

export type StaffRole = "admin" | "juriste" | "reviewer";

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  role: StaffRole;
}

export type AdminAuthResult =
  | { ok: true; admin: AuthenticatedAdmin }
  | { ok: false; response: NextResponse };

const CORPUS_EDITOR_ROLES: readonly StaffRole[] = ["admin", "juriste", "reviewer"];

async function verifyStaffRole(
  request: Request,
  allowedRoles: readonly StaffRole[],
  deniedMessage: string
): Promise<AdminAuthResult> {
  const authHeader = request.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);

  if (!match?.[1]) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentification requise (jeton Bearer manquant)." },
        { status: 401 }
      ),
    };
  }

  const token = match[1].trim();

  try {
    const supabaseAdmin = getSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !data.user) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Session invalide ou expirée. Veuillez vous reconnecter." },
          { status: 401 }
        ),
      };
    }

    // SÉCURITÉ SUPABASE : lecture stricte de `app_metadata.role` (jamais `user_metadata`)
    const appRole = data.user.app_metadata?.role as StaffRole | undefined;
    if (!appRole || !allowedRoles.includes(appRole)) {
      return {
        ok: false,
        response: NextResponse.json({ error: deniedMessage }, { status: 403 }),
      };
    }

    return {
      ok: true,
      admin: {
        id: data.user.id,
        email: data.user.email ?? appRole,
        role: appRole,
      },
    };
  } catch (err) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Erreur de configuration de l'authentification.",
        },
        { status: 503 }
      ),
    };
  }
}

/**
 * Réservé strictement aux administrateurs (`app_metadata.role === "admin"`),
 * par exemple pour supprimer définitivement un document ou consulter les logs complets.
 */
export async function requireAdmin(request: Request): Promise<AdminAuthResult> {
  return verifyStaffRole(
    request,
    ["admin"],
    "Accès réservé aux administrateurs Baolex (app_metadata.role = 'admin')."
  );
}

/**
 * Autorise les administrateurs ET les juristes relecteurs (`admin`, `juriste`, `reviewer`)
 * à alimenter le corpus contrôlé, tester l'IA et corriger les retours qualité.
 */
export async function requireCorpusEditor(
  request: Request
): Promise<AdminAuthResult> {
  return verifyStaffRole(
    request,
    CORPUS_EDITOR_ROLES,
    "Accès refusé : ce compte ne dispose pas d'un rôle habilité (admin ou juriste)."
  );
}
