import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase";

export const runtime = "nodejs";

export type ManagedUserRole = "user" | "juriste" | "admin";

function normalizeRole(raw: unknown): ManagedUserRole {
  const val = String(raw ?? "").toLowerCase();
  if (val === "admin") return "admin";
  if (val === "juriste" || val === "reviewer") return "juriste";
  return "user";
}

const patchUserSchema = z
  .object({
    userId: z.string().uuid(),
    role: z.enum(["user", "juriste", "admin"]).optional(),
    disabled: z.boolean().optional(),
    planCode: z.enum(["free", "student", "pro"]).optional(),
  })
  .refine(
    (v) =>
      v.role !== undefined || v.disabled !== undefined || v.planCode !== undefined,
    { message: "Aucune modification demandée." }
  );

const createUserSchema = z.object({
  email: z.string().trim().email("Adresse e-mail invalide."),
  password: z
    .string()
    .min(8, "Le mot de passe temporaire doit contenir au moins 8 caractères.")
    .max(128),
  fullName: z.string().trim().max(120).optional().default(""),
  role: z.enum(["user", "juriste", "admin"]).default("user"),
});

/**
 * GET /api/admin/users (F12 — Administrateurs uniquement)
 * Liste les comptes inscrits, leur rôle (défaut = "user"), leur plan actif et leur statut.
 */
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const supabaseAdmin = getSupabaseAdminClient();

    const [{ data: usersPage, error: listErr }, { data: profiles }, { data: subs }] =
      await Promise.all([
        supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 }),
        supabaseAdmin
          .from("profiles")
          .select("id, full_name, country, profession"),
        supabaseAdmin
          .from("subscriptions")
          .select("user_id, plan_code, status")
          .eq("status", "active"),
      ]);

    if (listErr) {
      return NextResponse.json(
        { error: `Impossible de lire les utilisateurs : ${listErr.message}` },
        { status: 500 }
      );
    }

    const profileMap = new Map(
      (profiles ?? []).map((p) => [p.id as string, p])
    );
    const subMap = new Map(
      (subs ?? []).map((s) => [s.user_id as string, String(s.plan_code)])
    );

    const now = Date.now();
    const users = (usersPage?.users ?? [])
      .map((u) => {
        const profile = profileMap.get(u.id);
        const bannedUntil = (u as { banned_until?: string | null }).banned_until;
        const isDisabled = Boolean(
          bannedUntil && new Date(bannedUntil).getTime() > now
        );
        const role = normalizeRole(u.app_metadata?.role);

        return {
          id: u.id,
          email: u.email ?? "",
          fullName:
            (profile?.full_name as string | null) ||
            String(u.user_metadata?.full_name ?? ""),
          profession: (profile?.profession as string | null) ?? "",
          country: (profile?.country as string | null) ?? "Togo",
          role,
          isDefaultRole: !u.app_metadata?.role || role === "user",
          planCode: subMap.get(u.id) ?? "free",
          isDisabled,
          createdAt: u.created_at,
          lastSignInAt: u.last_sign_in_at ?? null,
        };
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

    return NextResponse.json({
      currentAdminId: auth.admin.id,
      users,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erreur interne lors de la lecture des comptes.",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/admin/users (F12 — Administrateurs uniquement)
 * Permet de créer directement un compte (ex. un juriste partenaire) avec son rôle,
 * sans jamais avoir à ouvrir la console Supabase.
 */
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await request.json();
    const parsed = createUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstErr =
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] ??
        "Informations du compte invalides.";
      return NextResponse.json({ error: firstErr }, { status: 400 });
    }

    const { email, password, fullName, role } = parsed.data;
    const supabaseAdmin = getSupabaseAdminClient();

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: fullName ? { full_name: fullName } : {},
      app_metadata: role === "user" ? {} : { role },
    });

    if (error || !data.user) {
      return NextResponse.json(
        {
          error:
            error?.message ||
            "Impossible de créer ce compte (l'adresse e-mail existe peut-être déjà).",
        },
        { status: 400 }
      );
    }

    await supabaseAdmin.from("audit_logs").insert({
      actor_id: auth.admin.id,
      actor_email: auth.admin.email,
      action: "create_user_account",
      target_type: "user",
      target_id: data.user.id,
      details: { email, role, fullName },
    });

    return NextResponse.json(
      {
        created: {
          id: data.user.id,
          email: data.user.email,
          role,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erreur interne lors de la création du compte.",
      },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/admin/users (F12 — Administrateurs uniquement)
 * Modifie le rôle (`user` par défaut, `juriste`, `admin`), le plan ou l'état actif/désactivé d'un compte.
 */
export async function PATCH(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await request.json();
    const parsed = patchUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Paramètres de modification invalides." },
        { status: 400 }
      );
    }

    const { userId, role, disabled, planCode } = parsed.data;

    // Garde-fou : un administrateur ne peut pas se rétrograder ni se bloquer lui-même
    if (userId === auth.admin.id) {
      if (role !== undefined && role !== "admin") {
        return NextResponse.json(
          {
            error:
              "Par sécurité, vous ne pouvez pas retirer votre propre rôle administrateur.",
          },
          { status: 400 }
        );
      }
      if (disabled === true) {
        return NextResponse.json(
          {
            error:
              "Par sécurité, vous ne pouvez pas désactiver votre propre compte.",
          },
          { status: 400 }
        );
      }
    }

    const supabaseAdmin = getSupabaseAdminClient();
    const { data: targetData, error: getErr } =
      await supabaseAdmin.auth.admin.getUserById(userId);

    if (getErr || !targetData.user) {
      return NextResponse.json(
        { error: "Utilisateur introuvable." },
        { status: 404 }
      );
    }

    const authUpdates: {
      app_metadata?: Record<string, unknown>;
      ban_duration?: string;
    } = {};

    if (role !== undefined) {
      // Préserve les clés existantes de app_metadata (ex. provider, providers)
      const nextAppMeta: Record<string, unknown> = {
        ...(targetData.user.app_metadata ?? {}),
      };
      if (role === "user") {
        // Rôle par défaut : aucune élévation de privilège
        delete nextAppMeta.role;
      } else {
        nextAppMeta.role = role;
      }
      authUpdates.app_metadata = nextAppMeta;
    }

    if (disabled !== undefined) {
      authUpdates.ban_duration = disabled ? "876000h" : "none";
    }

    if (Object.keys(authUpdates).length > 0) {
      const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(
        userId,
        authUpdates
      );
      if (updErr) {
        return NextResponse.json(
          { error: `Échec de mise à jour du compte : ${updErr.message}` },
          { status: 500 }
        );
      }
    }

    // Attribution manuelle éventuelle d'un plan (ex. bêta-testeurs ou juristes partenaires)
    if (planCode !== undefined) {
      await supabaseAdmin
        .from("subscriptions")
        .update({ status: "canceled" })
        .eq("user_id", userId)
        .eq("status", "active");

      if (planCode !== "free") {
        const { error: subErr } = await supabaseAdmin
          .from("subscriptions")
          .insert({
            user_id: userId,
            plan_code: planCode,
            status: "active",
            payment_method: "admin_grant",
            provider_reference: `admin:${auth.admin.email}`,
          });

        if (subErr) {
          return NextResponse.json(
            { error: `Impossible d'activer le plan : ${subErr.message}` },
            { status: 500 }
          );
        }
      }
    }

    await supabaseAdmin.from("audit_logs").insert({
      actor_id: auth.admin.id,
      actor_email: auth.admin.email,
      action: "update_user_account",
      target_type: "user",
      target_id: userId,
      details: {
        targetEmail: targetData.user.email,
        ...(role !== undefined ? { role } : {}),
        ...(disabled !== undefined ? { disabled } : {}),
        ...(planCode !== undefined ? { planCode } : {}),
      },
    });

    return NextResponse.json({
      updated: {
        userId,
        role: role ?? normalizeRole(targetData.user.app_metadata?.role),
        disabled,
        planCode,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erreur interne lors de la modification du compte.",
      },
      { status: 500 }
    );
  }
}
