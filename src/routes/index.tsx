import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, ShieldCheck, Smartphone, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { isCurrentUserMaster } from "@/lib/fiado-queries";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "MeuCaixa — Administre seu comércio" },
      { name: "description", content: "Administre seu comércio de um só lugar: caixa, produtos, vendas, fiado e financeiro." },
      { property: "og:title", content: "MeuCaixa — Administre seu comércio" },
      { property: "og:description", content: "Administre seu comércio de um só lugar: caixa, produtos, vendas, fiado e financeiro." },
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
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        setSignedIn(true);
        // O master cai no painel dele, não na interface de uma empresa.
        const master = await isCurrentUserMaster();
        void navigate({ to: master ? "/master" : "/inicio", replace: true });
      }
    });
  }, [navigate]);

  return (
    <div className="flex min-h-screen flex-col justify-between bg-background px-5 py-8 text-foreground">
      <header className="mx-auto flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="/logo-meucaixa.webp" alt="MeuCaixa" className="h-9 w-9 rounded-xl" />
          <div className="leading-tight">
            <span className="block font-semibold">MeuCaixa</span>
            <span className="block text-xs text-muted-foreground">Administre seu comércio</span>
          </div>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link to={signedIn ? "/inicio" : "/auth"}>{signedIn ? "Abrir" : "Entrar"}</Link>
        </Button>
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-10">
        <img
          src="/hero-meucaixa.webp"
          alt="Dono de mercadinho atendendo uma cliente no balcão com o celular"
          className="mb-6 w-full rounded-2xl border border-border object-cover"
        />
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Administre seu comércio</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Seu comércio inteiro em um só lugar.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Caixa rápido, fiado organizado, vendas e lucro sempre na sua mão, sem calculadora e sem caderno.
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
            <span>Caixa rápido, com troco, Pix e cartão na hora.</span>
          </li>
          <li className="flex items-center gap-3">
            <Smartphone className="h-4 w-4 shrink-0 text-primary" />
            <span>Feito para o celular, direto no balcão.</span>
          </li>
          <li className="flex items-center gap-3">
            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
            <span>Fiado organizado e lucro sempre na sua mão.</span>
          </li>
        </ul>
      </main>

      <footer className="mx-auto w-full max-w-md text-center text-xs text-muted-foreground">
        MeuCaixa • Para pequenos comércios
      </footer>
    </div>
  );
}
