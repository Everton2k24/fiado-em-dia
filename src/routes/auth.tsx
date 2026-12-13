import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { isCurrentUserMaster } from "@/lib/fiado-queries";
import { lovable } from "@/integrations/lovable/index";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — MeuCaixa" },
      { name: "description", content: "Acesse o sistema interno de controle de fiado do seu comércio." },
      { property: "og:title", content: "Entrar — MeuCaixa" },
      { property: "og:description", content: "Acesse o sistema interno de controle de fiado do seu comércio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "login" | "signup" | "forgot";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkEmailMessage, setCheckEmailMessage] = useState<string | null>(null);

  /** Depois de entrar: o master cai no painel dele, o dono cai na empresa dele. */
  async function goHome() {
    const master = await isCurrentUserMaster();
    void navigate({ to: master ? "/master" : "/inicio", replace: true });
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        void goHome();
      }
    });
  }, [navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setCheckEmailMessage(null);

    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        void goHome();
      } else if (mode === "signup") {
        if (displayName.trim().length < 2) {
          toast.error("Informe seu nome.");
          setLoading(false);
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: displayName.trim() },
          },
        });
        if (error) throw error;
        if (data.session) {
          void goHome();
        } else {
          setCheckEmailMessage("Enviamos um link de confirmação para o seu e-mail. Confirme para continuar.");
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setCheckEmailMessage("Se o e-mail estiver cadastrado, enviamos um link para redefinir sua senha.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível concluir a autenticação.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSocial(provider: "google" | "lovable") {
    if (loading) return;
    setLoading(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        toast.error(result.error.message || "Falha ao entrar.");
        setLoading(false);
        return;
      }
      if (result.redirected) return;
      void goHome();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao entrar.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-xs">
        <div className="flex items-center gap-2.5">
          <img src="/logo-meucaixa.webp" alt="MeuCaixa" className="h-9 w-9 rounded-xl" />
          <div>
            <h1 className="text-lg font-bold leading-tight">MeuCaixa</h1>
            <p className="text-xs text-muted-foreground">Acesso restrito à equipe</p>
          </div>
        </div>

        {checkEmailMessage && (
          <div className="mt-4 rounded-lg border border-paid/30 bg-paid-soft p-3 text-xs text-paid">
            {checkEmailMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === "signup" && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-name">Seu nome</Label>
              <Input
                id="auth-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ex.: Everton"
                required
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="auth-email">E-mail</Label>
            <Input
              id="auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
              required
            />
          </div>

          {mode !== "forgot" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="auth-password">Senha</Label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setCheckEmailMessage(null);
                    }}
                    className="text-xs text-primary hover:underline"
                  >
                    Esqueci a senha
                  </button>
                )}
              </div>
              <Input
                id="auth-password"
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>
          )}

          <Button type="submit" className="h-11 w-full" disabled={loading}>
            {loading
              ? "Aguarde..."
              : mode === "login"
                ? "Entrar"
                : mode === "signup"
                  ? "Criar conta"
                  : "Enviar link de redefinição"}
          </Button>
        </form>

        {mode !== "forgot" && (
          <>
            <div className="my-4 flex items-center gap-3">
              <span className="h-px flex-1 bg-border" />
              <span className="text-xs text-muted-foreground">ou</span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <div className="space-y-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleSocial("google")}
                disabled={loading}
                className="h-10 w-full gap-2.5 border-[#747775] bg-[#FFFFFF] px-3 text-[14px] font-medium leading-5 text-[#1F1F1F] hover:bg-[#F8F9FA] hover:text-[#1F1F1F]"
                style={{ fontFamily: '"Google Sans", var(--font-sans)' }}
              >
                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0">
                  <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
                Continuar com Google
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => handleSocial("lovable")}
                disabled={loading}
                className="h-10 w-full gap-2.5"
              >
                <LovableMark className="h-[18px] w-[18px]" />
                Continuar com Lovable
              </Button>
            </div>
          </>
        )}

        <div className="mt-5 text-center text-xs text-muted-foreground">
          {mode === "login" ? (
            <>
              Ainda não tem conta?{" "}
              <button type="button" onClick={() => setMode("signup")} className="font-medium text-primary hover:underline">
                Criar conta
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setMode("login")} className="font-medium text-primary hover:underline">
              Voltar para entrar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}