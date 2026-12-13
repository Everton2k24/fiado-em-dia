import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CompanyAdmin } from "@/components/CompanyAdmin";
import { pageHead } from "@/components/PageHead";
import { setViewingAsCompany } from "@/lib/fiado-queries";

export const Route = createFileRoute("/_authenticated/master")({
  head: pageHead("Painel Master", "Gestão das empresas e proprietários da plataforma."),
  component: MasterPage,
});

function MasterPage() {
  // Voltou ao painel: não está mais vendo como uma empresa.
  useEffect(() => {
    setViewingAsCompany(false);
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Painel Master</h1>
      <p className="text-sm text-muted-foreground">
        Aqui você administra as empresas. Para testar uma empresa, abra ela como empresa — dá para entrar e sair
        quando quiser.
      </p>
      <CompanyAdmin />
    </div>
  );
}
