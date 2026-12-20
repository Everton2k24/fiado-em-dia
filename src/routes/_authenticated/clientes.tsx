import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronRight, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fiadoDataQueryOptions, requireCompanyView, userAccessQueryOptions } from "@/lib/fiado-queries";
import { useActiveCompany } from "@/hooks/use-active-company";
import { formatCurrency, normalizePhoneDigits, normalizeText } from "@/lib/format";
import { CustomerFormDialog } from "@/components/CustomerFormDialog";

export const Route = createFileRoute("/_authenticated/clientes")({
  head: () => ({
    meta: [
      { title: "Clientes — MeuCaixa" },
      { name: "description", content: "Cadastro e pesquisa de clientes do seu comércio." },
      { property: "og:title", content: "Clientes — MeuCaixa" },
      { property: "og:description", content: "Cadastro e pesquisa de clientes do seu comércio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    const access = await context.queryClient.ensureQueryData(userAccessQueryOptions());
    await context.queryClient.ensureQueryData(fiadoDataQueryOptions(access?.activeCompanyId ?? null));
  },
  beforeLoad: ({ context }) => requireCompanyView(context),
  component: ClientesPage,
});

type FilterMode = "all" | "pending" | "active" | "inactive";

function ClientesPage() {
  const navigate = useNavigate();
  const { companyId } = useActiveCompany();
  const { data } = useSuspenseQuery(fiadoDataQueryOptions(companyId));
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [formOpen, setFormOpen] = useState(false);

  const filtered = useMemo(() => {
    const qText = normalizeText(search);
    const qDigits = normalizePhoneDigits(search);

    return data.customers.filter((c) => {
      if (filter === "pending" && c.totals.balanceCents <= 0) return false;
      if (filter === "active" && c.status !== "active") return false;
      if (filter === "inactive" && c.status !== "inactive") return false;

      if (!qText && !qDigits) return true;
      const matchName = qText && normalizeText(c.name).includes(qText);
      const matchId = qText && c.identifier && normalizeText(c.identifier).includes(qText);
      const matchPhone = qDigits && normalizePhoneDigits(c.phone).includes(qDigits);
      return Boolean(matchName || matchId || matchPhone);
    });
  }, [data.customers, search, filter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Clientes</h1>
          <p className="text-xs text-muted-foreground">{data.customers.length} cadastrados</p>
        </div>
        <Button type="button" onClick={() => setFormOpen(true)} className="gap-1.5">
          <Plus className="h-4 w-4" />
          Novo cliente
        </Button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome ou telefone..."
          className="h-11 pl-9"
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { key: "all", label: "Todos" },
            { key: "pending", label: "Com pendência" },
            { key: "active", label: "Ativos" },
            { key: "inactive", label: "Inativos" },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              filter === item.key
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-accent"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Nenhum cliente encontrado.
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {filtered.map((c) => (
            <li key={c.id}>
              <Link
                to="/clientes/$customerId"
                params={{ customerId: c.id }}
                className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-medium">{c.name}</p>
                    {c.status === "inactive" && (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Inativo
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {c.phone || "Sem telefone"}
                    {c.identifier ? ` • ${c.identifier}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <div className="text-right">
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        c.totals.balanceCents > 0 ? "text-debt" : "text-paid"
                      }`}
                    >
                      {formatCurrency(c.totals.balanceCents)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {c.totals.balanceCents > 0 ? "Pendente" : "Em dia"}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <CustomerFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        existingCustomers={data.customers}
        onSaved={(id) => void navigate({ to: "/clientes/$customerId", params: { customerId: id } })}
      />
    </div>
  );
}