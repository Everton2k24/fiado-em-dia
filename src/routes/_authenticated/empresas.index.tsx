import { createFileRoute } from "@tanstack/react-router";
import { CompanyAdmin } from "@/components/CompanyAdmin";
import { pageHead } from "@/components/PageHead";

export const Route = createFileRoute("/_authenticated/empresas/")({
  head: pageHead("Empresas", "Cadastro e lista das empresas da plataforma."),
  component: EmpresasPage,
});

function EmpresasPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Empresas</h1>
        <p className="text-sm text-muted-foreground">
          Cadastre as empresas e veja quem já está na plataforma. Toque em Gerenciar para entrar numa empresa e mexer
          nas coisas dela.
        </p>
      </div>
      <CompanyAdmin />
    </div>
  );
}
