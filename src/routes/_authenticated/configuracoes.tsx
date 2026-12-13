import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { LogOut, Shield } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { teamMembersQueryOptions, userAccessQueryOptions, type AppRole } from "@/lib/fiado-queries";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — MeuCaixa" },
      { name: "description", content: "Perfil, senha de acesso e equipe autorizada." },
      { property: "og:title", content: "Configurações — MeuCaixa" },
      { property: "og:description", content: "Perfil, senha de acesso e equipe autorizada." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(userAccessQueryOptions()),
  component: ConfiguracoesPage,
});

function ConfiguracoesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: access } = useSuspenseQuery(userAccessQueryOptions());
  const [displayName, setDisplayName] = useState(access?.displayName ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const { data: teamMembers } = useQuery({
    ...teamMembersQueryOptions(),
    enabled: Boolean(access?.isAdmin),
  });

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!access || displayName.trim().length < 2) {
      toast.error("Informe um nome com pelo menos 2 caracteres.");
      return;
    }
    setSavingProfile(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: displayName.trim() })
        .eq("id", access.userId);
      if (error) throw error;
      toast.success("Nome atualizado.");
      await queryClient.invalidateQueries({ queryKey: ["user-access"] });
      await queryClient.invalidateQueries({ queryKey: ["fiado-data"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar perfil.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSetRole(userId: string, role: AppRole | "none") {
    try {
      const { error: delErr } = await supabase.from("user_roles").delete().eq("user_id", userId);
      if (delErr) throw delErr;
      if (role !== "none") {
        const { error: insErr } = await supabase.from("user_roles").insert({ user_id: userId, role });
        if (insErr) throw insErr;
      }
      toast.success("Permissão atualizada.");
      await queryClient.invalidateQueries({ queryKey: ["team-members"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar permissão.");
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("As senhas não conferem.");
      return;
    }
    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      toast.success("Senha alterada.");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao alterar a senha.");
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">Configurações</h1>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-bold">Seu perfil</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {access?.email} • {access?.isAdmin ? "Administrador" : "Operador"}
        </p>
        <form onSubmit={handleSaveProfile} className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <Label htmlFor="cfg-name" className="text-xs">Nome exibido nos lançamentos</Label>
            <Input id="cfg-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          </div>
          <Button type="submit" disabled={savingProfile}>
            {savingProfile ? "Salvando..." : "Salvar"}
          </Button>
        </form>
      </section>

      {access?.isAdmin && (
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold">Equipe e permissões</h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Novas contas ficam bloqueadas até um administrador liberar o acesso como Operador ou Administrador.
          </p>

          <ul className="mt-3 divide-y divide-border">
            {(teamMembers ?? []).map((member) => {
              const currentRole: AppRole | "none" = member.roles.includes("admin")
                ? "admin"
                : member.roles.includes("operator")
                  ? "operator"
                  : "none";
              const isSelf = member.id === access.userId;

              return (
                <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{member.display_name}</p>
                    <p className="truncate text-xs text-muted-foreground">{member.email ?? "—"}</p>
                  </div>
                  <select
                    value={currentRole}
                    disabled={isSelf}
                    onChange={(e) => handleSetRole(member.id, e.target.value as AppRole | "none")}
                    aria-label={`Permissão de ${member.display_name}`}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs font-medium disabled:opacity-60"
                  >
                    <option value="none">Sem acesso</option>
                    <option value="operator">Operador</option>
                    <option value="admin">Administrador</option>
                  </select>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-bold">Alterar senha</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Troca a senha da sua conta. Na próxima vez que entrar, use a senha nova.
        </p>
        <form onSubmit={handleChangePassword} className="mt-3.5 flex flex-col gap-2.5">
          <div className="space-y-1">
            <Label htmlFor="cfg-new-password" className="text-xs">Nova senha (mín. 6 caracteres)</Label>
            <Input
              id="cfg-new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="cfg-confirm-password" className="text-xs">Confirmar nova senha</Label>
            <Input
              id="cfg-confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={changingPassword}>
            {changingPassword ? "Alterando..." : "Alterar senha"}
          </Button>
        </form>
      </section>

      <Button type="button" variant="outline" className="h-11 w-full gap-2 text-destructive" onClick={handleSignOut}>
        <LogOut className="h-4 w-4" />
        Sair da conta
      </Button>
    </div>
  );
}