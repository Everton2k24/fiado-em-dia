import { createFileRoute, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { userAccessQueryOptions } from "@/lib/fiado-queries";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) {
      throw redirect({ to: "/auth" });
    }
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: access, isLoading } = useQuery(userAccessQueryOptions());

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Carregando...</p>
      </div>
    );
  }

  if (!access || !access.isMember) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 text-center shadow-xs">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-lg font-bold">Acesso pendente de liberação</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sua conta ({access?.email}) ainda não foi autorizada para acessar os dados do seu comércio.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Peça ao administrador da loja para liberar seu perfil em Configurações → Equipe.
          </p>
          <Button variant="outline" className="mt-5 w-full gap-2" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" />
            Sair da conta
          </Button>
        </div>
      </div>
    );
  }

  return (
    <AppShell access={access}>
      <Outlet />
    </AppShell>
  );
}