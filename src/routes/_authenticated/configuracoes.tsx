import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Info, KeyRound, LogOut, Mail, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { userAccessQueryOptions } from "@/lib/fiado-queries";
import { getCurrentTheme, setTheme, type Theme } from "@/lib/theme";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — MeuCaixa" },
      { name: "description", content: "Perfil e senha de acesso." },
      { property: "og:title", content: "Configurações — MeuCaixa" },
      { property: "og:description", content: "Perfil e senha de acesso." },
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

  const [theme, setThemeState] = useState<Theme>("light");
  useEffect(() => {
    setThemeState(getCurrentTheme());
  }, []);

  function handleToggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setThemeState(next);
  }

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [changingEmail, setChangingEmail] = useState(false);

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [sendingRecovery, setSendingRecovery] = useState(false);

  const roleLabel = access?.isMaster ? "Master" : access?.isOwner ? "Dono" : access?.isAdmin ? "Administrador" : "Operador";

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
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar perfil.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!access) return;
    if (newPassword.length < 6) {
      toast.error("A senha nova precisa ter pelo menos 6 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("As senhas não conferem.");
      return;
    }
    setChangingPassword(true);
    try {
      // Confere a senha atual antes de trocar: se estiver errada, não troca.
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: access.email,
        password: currentPassword,
      });
      if (signInError) {
        toast.error("Senha atual incorreta.");
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      toast.success("Senha alterada.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordForm(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao alterar a senha.");
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleForgotCurrentPassword() {
    if (!access) return;
    setSendingRecovery(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(access.email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success(`Enviamos um link de recuperação para ${access.email}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao enviar o link de recuperação.");
    } finally {
      setSendingRecovery(false);
    }
  }

  async function handleChangeEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!access) return;
    const email = newEmail.trim().toLowerCase();
    if (!email.includes("@")) {
      toast.error("Informe um e-mail válido.");
      return;
    }
    if (email === access.email.toLowerCase()) {
      toast.error("Esse já é o e-mail da sua conta.");
      return;
    }
    setChangingEmail(true);
    try {
      // Confere a senha antes de pedir a troca, igual na troca de senha.
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: access.email,
        password: emailPassword,
      });
      if (signInError) {
        toast.error("Senha incorreta.");
        return;
      }
      const { error } = await supabase.auth.updateUser({ email });
      if (error) throw error;
      toast.success("Enviamos um link de confirmação por e-mail. A troca só vale depois que você confirmar pelo link.");
      setNewEmail("");
      setEmailPassword("");
      setShowEmailForm(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao trocar o e-mail.");
    } finally {
      setChangingEmail(false);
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
      <div>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold">Configurações</h1>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground"
              onClick={handleToggleTheme}
            >
              {theme === "dark" ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            </button>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Pra que serve o botão de tema"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground"
                >
                  <Info className="h-4.5 w-4.5" />
                </button>
              </PopoverTrigger>
              <PopoverContent side="bottom" align="end" className="w-52 p-3 text-xs leading-relaxed">
                Troca o tema claro e escuro, pra ajustar a visão à noite.
              </PopoverContent>
            </Popover>
          </div>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-bold">Seu perfil</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {access?.email} • {roleLabel}
        </p>
        <form onSubmit={handleSaveProfile} className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <Label htmlFor="cfg-name" className="text-xs">Seu nome</Label>
            <Input id="cfg-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          </div>
          <Button type="submit" disabled={savingProfile}>
            {savingProfile ? "Salvando..." : "Salvar"}
          </Button>
        </form>
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-bold">Segurança</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Senha de acesso da sua conta.</p>

        {!showPasswordForm ? (
          <Button
            type="button"
            variant="outline"
            className="mt-3.5 w-full gap-2"
            onClick={() => setShowPasswordForm(true)}
          >
            <KeyRound className="h-4 w-4" />
            Alterar senha
          </Button>
        ) : (
          <form onSubmit={handleChangePassword} className="mt-3.5 flex flex-col gap-2.5">
            <div className="space-y-1">
              <Label htmlFor="cfg-current-password" className="text-xs">Senha atual</Label>
              <Input
                id="cfg-current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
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
              {changingPassword ? "Alterando..." : "Salvar nova senha"}
            </Button>
            <button
              type="button"
              className="self-center text-xs font-medium text-primary disabled:opacity-60"
              disabled={sendingRecovery}
              onClick={handleForgotCurrentPassword}
            >
              {sendingRecovery ? "Enviando link..." : "Esqueci a senha atual"}
            </button>
            <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
              Se você esqueceu a senha atual, a gente manda um link de recuperação para o seu e-mail e você cria uma
              senha nova por lá.
            </p>
          </form>
        )}

        {!showEmailForm ? (
          <Button
            type="button"
            variant="outline"
            className="mt-2.5 w-full gap-2"
            onClick={() => setShowEmailForm(true)}
          >
            <Mail className="h-4 w-4" />
            Trocar e-mail
          </Button>
        ) : (
          <form onSubmit={handleChangeEmail} className="mt-3.5 flex flex-col gap-2.5">
            <div className="space-y-1">
              <Label htmlFor="cfg-new-email" className="text-xs">Novo e-mail</Label>
              <Input
                id="cfg-new-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cfg-email-password" className="text-xs">Sua senha</Label>
              <Input
                id="cfg-email-password"
                type="password"
                value={emailPassword}
                onChange={(e) => setEmailPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={changingEmail}>
              {changingEmail ? "Enviando..." : "Enviar confirmação"}
            </Button>
            <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
              A gente manda um link de confirmação por e-mail. O e-mail da conta só troca depois que você confirmar
              pelo link.
            </p>
          </form>
        )}
      </section>

      <Button type="button" variant="outline" className="h-11 w-full gap-2 text-destructive" onClick={handleSignOut}>
        <LogOut className="h-4 w-4" />
        Sair da conta
      </Button>
    </div>
  );
}
