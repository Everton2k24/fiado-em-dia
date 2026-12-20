import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Building2, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/components/PageHead";
import { useActiveCompany } from "@/hooks/use-active-company";
import { setViewingAsCompany } from "@/lib/fiado-queries";
import { formatCurrency, formatDateBR } from "@/lib/format";
import {
  masterCompaniesQueryOptions,
  platformActivityQueryOptions,
  platformTodaySalesQueryOptions,
  type CompanyRow,
} from "@/lib/platform-queries";

export const Route = createFileRoute("/_authenticated/master")({
  head: pageHead("Painel Master", "Visão geral das empresas da plataforma."),
  // Voltou ao painel: não está mais vendo como uma empresa.
  beforeLoad: () => {
    setViewingAsCompany(false);
  },
  component: MasterPage,
});

/** Por que essa empresa precisa de atenção, ou null se estiver tudo bem. */
function attentionReason(company: CompanyRow, lastMovementAt: string | undefined): string | null {
  if (company.status !== "active") return "está desativada";
  if (company.owners.length === 0) return "está sem dono vinculado";
  if (!lastMovementAt) return "ainda não teve movimentação";
  const days = Math.floor((Date.now() - new Date(lastMovementAt).getTime()) / 86_400_000);
  if (days > 7) return `sem movimentação há ${days} dias`;
  return null;
}

function relativeWhen(iso: string): string {
  const then = new Date(iso).getTime();
  const diffMs = Date.now() - then;
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "ontem";
  if (days < 7) return `há ${days} dias`;
  return formatDateBR(iso);
}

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
  const { data: activity } = useQuery({
    ...platformActivityQueryOptions(),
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

  const attention = activity
    ? companies
        .map((c) => ({ company: c, reason: attentionReason(c, activity.lastMovementByCompany[c.id]) }))
        .filter((a): a is { company: CompanyRow; reason: string } => a.reason !== null)
    : [];

  const companyName = new Map(companies.map((c) => [c.id, c.name]));
  const feed = [
    ...companies.map((c) => ({
      at: c.created_at,
      text: `Empresa cadastrada: ${c.name}`,
      companyId: c.id,
    })),
    ...(activity?.recentSales ?? []).map((s) => ({
      at: s.occurredAt,
      text: `Venda de ${formatCurrency(s.totalCents)} em ${companyName.get(s.companyId) ?? "empresa"}`,
      companyId: s.companyId,
    })),
  ]
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 8);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Painel Master</h1>
        <p className="text-sm text-muted-foreground">Visão geral da sua plataforma.</p>
      </div>

      {attention.length > 0 && (
        <div className="space-y-2">
          {attention.map(({ company, reason }) => (
            <Link
              key={company.id}
              to="/empresas/$companyId"
              params={{ companyId: company.id }}
              className="flex items-center gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5"
            >
              <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />
              <p className="min-w-0 text-sm">
                <strong>{company.name}</strong> precisa de atenção: {reason}.
              </p>
            </Link>
          ))}
        </div>
      )}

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
                  {c.owners.length > 0 ? (c.owners[0].email ?? c.owners[0].display_name) : "sem dono"}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>
          ))
        )}
      </section>

      {feed.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="font-semibold">Atividade recente</h2>
          <div className="divide-y divide-border rounded-xl border border-border bg-card">
            {feed.map((item, i) => (
              <Link
                key={`${item.at}-${i}`}
                to="/empresas/$companyId"
                params={{ companyId: item.companyId }}
                className="flex items-baseline justify-between gap-3 px-4 py-3"
              >
                <span className="min-w-0 truncate text-sm">{item.text}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{relativeWhen(item.at)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
