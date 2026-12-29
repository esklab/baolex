"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Loader2,
  Scale,
  Search,
  Shield,
  User,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";

type ManagedRole = "user" | "juriste" | "admin";
type PlanCode = "free" | "student" | "pro";

interface ManagedUserRow {
  id: string;
  email: string;
  fullName: string;
  profession: string;
  country: string;
  role: ManagedRole;
  isDefaultRole: boolean;
  planCode: PlanCode;
  isDisabled: boolean;
  createdAt: string;
  lastSignInAt: string | null;
}

interface AdminUsersManagerProps {
  accessToken: string;
}

const ROLE_META: Record<
  ManagedRole,
  { label: string; badgeCls: string; desc: string }
> = {
  user: {
    label: "Utilisateur (par défaut)",
    badgeCls: "border-[#E5D8C3] bg-[#FCF9F4] text-[#5C4330]",
    desc: "Pose des questions, consulte l'historique et vérifie des documents selon son plan.",
  },
  juriste: {
    label: "Juriste",
    badgeCls: "border-[#D49B35]/50 bg-[#FDF5E3] text-[#8A5A10]",
    desc: "Accède à /juriste pour ajouter des textes officiels, tester et corriger Baolex.",
  },
  admin: {
    label: "Administrateur",
    badgeCls: "border-[#261409] bg-[#261409] text-[#F5D284]",
    desc: "Accès complet : gestion du corpus, suppressions, journal d'audit et rôles.",
  },
};

export function AdminUsersManager({ accessToken }: AdminUsersManagerProps) {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<ManagedUserRow[]>([]);
  const [currentAdminId, setCurrentAdminId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<ManagedRole | "all">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Formulaire de création directe d'un compte (ex. juriste partenaire)
  const [showCreate, setShowCreate] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newRole, setNewRole] = useState<ManagedRole>("juriste");
  const [creating, setCreating] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Impossible de charger les comptes.");
      }
      setUsers((data.users ?? []) as ManagedUserRow[]);
      setCurrentAdminId(data.currentAdminId ?? null);
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Erreur de chargement.",
      });
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.profession.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  const handleUpdateUser = async (
    userId: string,
    payload: { role?: ManagedRole; disabled?: boolean; planCode?: PlanCode },
    successLabel: string
  ) => {
    setBusyId(userId);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ userId, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Modification impossible.");
      }
      setMessage({ type: "success", text: successLabel });
      await loadUsers();
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Erreur lors de la mise à jour.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          email: newEmail.trim(),
          password: newPassword,
          fullName: newFullName.trim(),
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Impossible de créer ce compte.");
      }

      setMessage({
        type: "success",
        text: `Compte créé pour ${newEmail.trim()} avec le rôle « ${ROLE_META[newRole].label} ». Il peut se connecter immédiatement.`,
      });
      setNewEmail("");
      setNewPassword("");
      setNewFullName("");
      setNewRole("juriste");
      setShowCreate(false);
      await loadUsers();
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Erreur lors de la création.",
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Légende claire des 3 rôles */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {(["user", "juriste", "admin"] as ManagedRole[]).map((r) => {
          const meta = ROLE_META[r];
          const Icon = r === "admin" ? Shield : r === "juriste" ? Scale : User;
          const count = users.filter((u) => u.role === r).length;
          return (
            <div
              key={r}
              className="rounded-2xl border border-[#E5D8C3] bg-white p-4 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeCls}`}
                >
                  <Icon className="h-3 w-3" />
                  {meta.label}
                </span>
                <span className="text-xs font-bold text-[#261409]">{count}</span>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[#7A614B]">
                {meta.desc}
              </p>
            </div>
          );
        })}
      </div>

      {/* Panneau principal de gestion */}
      <section className="rounded-2xl border border-[#E5D8C3] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#C68B22]" />
              <h2 className="font-serif text-lg font-bold text-[#261409]">
                Gestion des comptes &amp; des rôles
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#7A614B]">
              Tout nouveau compte inscrit reçoit automatiquement le rôle{" "}
              <strong>Utilisateur (par défaut)</strong>. Changez un rôle ou un plan
              en 1 clic sans ouvrir Supabase.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C68B22] to-[#9E6A11] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {showCreate ? "Fermer le formulaire" : "Créer un compte (Juriste / Admin)"}
          </button>
        </div>

        {message && (
          <div
            className={`mt-4 flex items-start gap-2 rounded-xl border px-4 py-3 text-xs ${
              message.type === "success"
                ? "border-[#D49B35]/50 bg-[#FDF5E3] text-[#7C4F0D]"
                : "border-red-200 bg-red-50 text-red-900"
            }`}
          >
            {message.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#C68B22]" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <p>{message.text}</p>
          </div>
        )}

        {/* Formulaire optionnel de création directe d'un compte */}
        {showCreate && (
          <form
            onSubmit={handleCreateUser}
            className="mt-5 rounded-xl border border-[#D49B35]/40 bg-[#FCF9F4] p-4"
          >
            <h3 className="font-serif text-sm font-bold text-[#261409]">
              Créer un nouveau compte directement avec son rôle
            </h3>
            <p className="mt-0.5 text-[11px] text-[#7A614B]">
              L&apos;adresse est confirmée immédiatement : transmettez ensuite
              l&apos;email, le mot de passe temporaire et le lien{" "}
              <code>/juriste</code> à votre collaborateur.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-[11px] font-semibold text-[#4A3321]">
                  Nom complet
                </label>
                <input
                  type="text"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Ex. : Me Kossi Adjo"
                  className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-3 py-2 text-xs text-[#261409] focus:border-[#C68B22] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#4A3321]">
                  Adresse e-mail *
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="juriste@cabinet.tg"
                  className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-3 py-2 text-xs text-[#261409] focus:border-[#C68B22] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#4A3321]">
                  Mot de passe temporaire *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 8 caractères"
                  className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-3 py-2 text-xs text-[#261409] focus:border-[#C68B22] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#4A3321]">
                  Rôle attribué *
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as ManagedRole)}
                  className="mt-1 w-full rounded-lg border border-[#DFD0B8] bg-white px-3 py-2 text-xs text-[#261409]"
                >
                  <option value="user">Utilisateur (par défaut)</option>
                  <option value="juriste">Juriste (accès /juriste)</option>
                  <option value="admin">Administrateur</option>
                </select>
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#261409] px-4 py-2 text-xs font-semibold text-[#FCF9F4] hover:bg-[#3B2110] disabled:opacity-50"
              >
                {creating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5 text-[#E6B852]" />
                )}
                Créer ce compte
              </button>
            </div>
          </form>
        )}

        {/* Barre de recherche & filtres */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#8C735B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par email ou nom…"
              className="w-full rounded-xl border border-[#DFD0B8] bg-[#FCF9F4] py-2 pl-9 pr-3 text-xs text-[#261409] focus:border-[#C68B22] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl bg-[#F5EEE2] p-1 text-[11px]">
            {(
              [
                { id: "all", label: `Tous (${users.length})` },
                { id: "admin", label: "Admins" },
                { id: "juriste", label: "Juristes" },
                { id: "user", label: "Utilisateurs" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`rounded-lg px-2.5 py-1 font-semibold ${
                  roleFilter === tab.id
                    ? "bg-white text-[#261409] shadow-xs"
                    : "text-[#7A614B]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Liste des comptes */}
        <div className="mt-4 space-y-2.5">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-xs text-[#7A614B]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#C68B22]" />
              Chargement des comptes…
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DFD0B8] bg-[#FCF9F4] p-6 text-center text-xs text-[#7A614B]">
              Aucun compte trouvé pour ce filtre.
            </div>
          ) : (
            filteredUsers.map((u) => {
              const isSelf = u.id === currentAdminId;
              const isBusy = busyId === u.id;
              return (
                <div
                  key={u.id}
                  className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                    u.isDisabled
                      ? "border-red-200 bg-red-50/40 opacity-80"
                      : "border-[#E5D8C3] bg-[#FCF9F4]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-xs font-bold text-[#261409]">
                        {u.email}
                      </span>
                      {isSelf && (
                        <span className="rounded-full bg-[#261409] px-2 py-0.5 text-[10px] font-semibold text-[#E6B852]">
                          Vous
                        </span>
                      )}
                      {u.isDisabled && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                          Désactivé
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#7A614B]">
                      {u.fullName ? `${u.fullName} · ` : ""}
                      Inscrit le{" "}
                      {new Date(u.createdAt).toLocaleDateString("fr-FR")}
                      {u.lastSignInAt
                        ? ` · Dernière connexion : ${new Date(
                            u.lastSignInAt
                          ).toLocaleDateString("fr-FR")}`
                        : " · Jamais connecté"}
                    </p>
                  </div>

                  {/* Contrôles directs : Rôle + Plan + Activer/Désactiver */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <label className="text-[11px] font-medium text-[#7A614B]">
                        Rôle :
                      </label>
                      <select
                        disabled={isSelf || isBusy}
                        value={u.role}
                        onChange={(e) => {
                          const nextRole = e.target.value as ManagedRole;
                          void handleUpdateUser(
                            u.id,
                            { role: nextRole },
                            `Rôle de ${u.email} mis à jour : ${ROLE_META[nextRole].label}.`
                          );
                        }}
                        className="rounded-lg border border-[#DFD0B8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#261409] disabled:opacity-60"
                      >
                        <option value="user">Utilisateur (par défaut)</option>
                        <option value="juriste">Juriste</option>
                        <option value="admin">Administrateur</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <label className="text-[11px] font-medium text-[#7A614B]">
                        Plan :
                      </label>
                      <select
                        disabled={isBusy}
                        value={u.planCode}
                        onChange={(e) => {
                          const nextPlan = e.target.value as PlanCode;
                          void handleUpdateUser(
                            u.id,
                            { planCode: nextPlan },
                            `Plan de ${u.email} passé sur « ${nextPlan} ».`
                          );
                        }}
                        className="rounded-lg border border-[#DFD0B8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4A3321] disabled:opacity-60"
                      >
                        <option value="free">Gratuit (5 q/j)</option>
                        <option value="student">Étudiant (30 q/j)</option>
                        <option value="pro">Pro (200 q/j)</option>
                      </select>
                    </div>

                    {!isSelf && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleUpdateUser(
                            u.id,
                            { disabled: !u.isDisabled },
                            u.isDisabled
                              ? `Compte ${u.email} réactivé.`
                              : `Compte ${u.email} désactivé.`
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                          u.isDisabled
                            ? "border-[#C6DBC8] bg-[#EEF4EE] text-[#1F4D2E] hover:bg-[#DFEBDF]"
                            : "border-red-200 bg-white text-red-700 hover:bg-red-50"
                        }`}
                        title={
                          u.isDisabled
                            ? "Réactiver ce compte"
                            : "Désactiver temporairement ce compte (F12)"
                        }
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : u.isDisabled ? (
                          <UserCheck className="h-3.5 w-3.5" />
                        ) : (
                          <Ban className="h-3.5 w-3.5" />
                        )}
                        {u.isDisabled ? "Réactiver" : "Désactiver"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
