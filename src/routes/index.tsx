import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, ShieldCheck, Smartphone, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Gestão Comércio" },
      { name: "description", content: "Controle interno de clientes, compras no fiado e pagamentos do seu comércio." },
      { property: "og:title", content: "Gestão Comércio" },
      { property: "og:description", content: "Controle interno de clientes, compras no fiado e pagamentos do seu comércio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setSignedIn(true);
        void navigate({ to: "/inicio", replace: true });
      }
    });
  }, [navigate]);

  return (
    <div className="flex min-h-screen flex-col justify-between bg-background px-5 py-8 text-foreground">
      <header className="mx-auto flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
            G
          </span>
          <div className="leading-tight">
            <span className="block font-semibold">Gestão Comércio</span>
            <span className="block text-xs text-muted-foreground">Sistema interno</span>
          </div>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link to={signedIn ? "/inicio" : "/auth"}>{signedIn ? "Abrir" : "Entrar"}</Link>
        </Button>
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-10">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Controle de fiado</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Clientes, compras e pagamentos em um só lugar.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Caixa, produtos, vendas, fiado e financeiro, acompanhar saldos automaticamente e manter o histórico organizado.
        </p>

        <div className="mt-6">
          <Button asChild size="lg" className="w-full gap-2">
            <Link to={signedIn ? "/inicio" : "/auth"}>
              {signedIn ? "Acessar painel" : "Entrar na conta"}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>

        <ul className="mt-8 space-y-3 border-t border-border pt-6 text-sm text-muted-foreground">
          <li className="flex items-center gap-3">
            <Wallet className="h-4 w-4 shrink-0 text-primary" />
            <span>Saldo calculado automaticamente em centavos inteiros.</span>
          </li>
          <li className="flex items-center gap-3">
            <Smartphone className="h-4 w-4 shrink-0 text-primary" />
            <span>Feito para uso rápido no celular Android.</span>
          </li>
          <li className="flex items-center gap-3">
            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
            <span>Acesso restrito à equipe autorizada da loja.</span>
          </li>
        </ul>
      </main>

      <footer className="mx-auto w-full max-w-md text-center text-xs text-muted-foreground">
        Gestão Comércio • Plataforma para pequenos comércios
      </footer>
    </div>
  );
}
