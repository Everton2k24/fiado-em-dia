import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/components/PageHead";
import { useActiveCompany } from "@/hooks/use-active-company";
import { setViewingAsCompany } from "@/lib/fiado-queries";
import { formatCurrency } from "@/lib/format";
import { masterCompaniesQueryOptions, platformTodaySalesQueryOptions } from "@/lib/platform-queries";

export const Route = createFileRoute("/_authenticated/master")({
  head: pageHead("Painel Master", "Visão geral das empresas da plataforma."),
  // Voltou ao painel: não está mais vendo como uma empresa.
  beforeLoad: () => {
    setViewingAsCompany(false);
  },
  component: MasterPage,
});

function MasterPage() {
  const { access } = useActiveCompany();
  const { data: companies = [], isPending } = useQuery({
    ...masterCompaniesQueryOptions(),
    enabled: Boolean(access?.isMaster),
  });
  const { data: todaySales } = useQuery({
    ...platformTodaySalesQueryOptions(),
    enabled: Boolean(access?.isMaster),
  });

  if (!access?.isMaster) {
    return <p className="text-sm text-muted-foreground">Acesso restrito ao administrador master.</p>;
  }

  const activeCount = companies.filter((c) => c.status === "active").length;
  const stats = [
    { label: "Empresas", value: isPending ? "–" : String(companies.length) },
    { label: "Ativas", value: isPending ? "–" : String(activeCount) },
    { label: "Inativas", value: isPending ? "–" : String(companies.length - activeCount) },
    { label: "Vendas hoje", value: todaySales ? formatCurrency(todaySales.totalCents) : "–" },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Painel Master</h1>
        <p className="text-sm text-muted-foreground">Visão geral da sua plataforma.</p>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card p-4">
            <p className="truncate text-2xl font-bold">{stat.value}</p>
            <p className="text-xs text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </div>

      <section className="space-y-2.5">
        <h2 className="font-semibold">Empresas</h2>
        {companies.length === 0 && !isPending ? (
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">
              Nenhuma empresa cadastrada ainda. Cadastre a primeira ou crie uma de teste na aba Empresas.
            </p>
            <Button asChild className="w-full gap-1.5">
              <Link to="/empresas">
                <Building2 className="h-4 w-4" />
                Ir para Empresas
              </Link>
            </Button>
          </div>
        ) : (
          companies.map((c) => (
            <Link
              key={c.id}
              to="/empresas/$companyId"
              params={{ companyId: c.id }}
              className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {c.segment} · {c.status === "active" ? "Ativa" : "Inativa"} ·{" "}
                  {c.owners[0]?.email ?? c.owners[0]?.display_name ?? "sem dono"}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>
          ))
        )}
      </section>
    </div>
  );
}
