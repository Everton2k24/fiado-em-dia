import { createFileRoute } from "@tanstack/react-router";
import { CompanyAdmin } from "@/components/CompanyAdmin";
import { pageHead } from "@/components/PageHead";

export const Route = createFileRoute("/_authenticated/master")({
  head: pageHead("Painel Master", "Gestão das empresas e proprietários da plataforma."),
  component: MasterPage,
});

function MasterPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Painel Master</h1>
      <CompanyAdmin />
    </div>
  );
}
