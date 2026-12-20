import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronRight, Search, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fiadoDataQueryOptions, requireCompanyView, userAccessQueryOptions } from "@/lib/fiado-queries";
import { useActiveCompany } from "@/hooks/use-active-company";
import { formatCurrency, formatDateBR, normalizePhoneDigits, normalizeText } from "@/lib/format";
import { PaymentDialog } from "@/components/TransactionDialogs";

export const Route = createFileRoute("/_authenticated/fiado")({
  head: () => ({
    meta: [
      { title: "Fiado — MeuCaixa" },
      { name: "description", content: "Consulta geral de clientes com saldo pendente no seu comércio." },
      { property: "og:title", content: "Fiado — MeuCaixa" },
      { property: "og:description", content: "Consulta geral de clientes com saldo pendente no seu comércio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    const access = await context.queryClient.ensureQueryData(userAccessQueryOptions());
    await context.queryClient.ensureQueryData(fiadoDataQueryOptions(access?.activeCompanyId ?? null));
  },
  beforeLoad: ({ context }) => requireCompanyView(context),
  component: FiadoPage,
});

type SortMode = "balance" | "recent" | "name";

function FiadoPage() {
  const { companyId } = useActiveCompany();
  const { data } = useSuspenseQuery(fiadoDataQueryOptions(companyId));
  const [search, setSearch] = useState("");
  const [onlyPending, setOnlyPending] = useState(true);
  const [sortBy, setSortBy] = useState<SortMode>("balance");
  const [payCustomerId, setPayCustomerId] = useState<string | null>(null);

  const totalPendingCents = useMemo(
    () => data.customers.reduce((sum, c) => sum + Math.max(0, c.totals.balanceCents), 0),
    [data.customers],
  );

  const list = useMemo(() => {
    const qText = normalizeText(search);
    const qDigits = normalizePhoneDigits(search);

    const filtered = data.customers.filter((c) => {
      if (onlyPending && c.totals.balanceCents <= 0) return false;
      if (!qText && !qDigits) return true;
      const matchName = qText && normalizeText(c.name).includes(qText);
      const matchPhone = qDigits && normalizePhoneDigits(c.phone).includes(qDigits);
      return Boolean(matchName || matchPhone);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "balance") return b.totals.balanceCents - a.totals.balanceCents || a.name.localeCompare(b.name);
      if (sortBy === "recent") {
        const da = a.totals.lastMovementAt ?? "";
        const db = b.totals.lastMovementAt ?? "";
        return db.localeCompare(da);
      }
      return a.name.localeCompare(b.name);
    });
  }, [data.customers, search, onlyPending, sortBy]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-xs text-muted-foreground">Total geral pendente</p>
        <p className="mt-0.5 text-2xl font-bold tabular-nums text-debt">{formatCurrency(totalPendingCents)}</p>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar cliente..."
          className="h-11 pl-9"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setOnlyPending(true)}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              onlyPending ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"
            }`}
          >
            Com pendência
          </button>
          <button
            type="button"
            onClick={() => setOnlyPending(false)}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              !onlyPending ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"
            }`}
          >
            Todos
          </button>
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortMode)}
          aria-label="Ordenar por"
          className="h-8 rounded-md border border-input bg-card px-2.5 text-xs font-medium"
        >
          <option value="balance">Maior saldo</option>
          <option value="recent">Última movimentação</option>
          <option value="name">Nome (A–Z)</option>
        </select>
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          {onlyPending ? "Nenhum cliente com saldo pendente." : "Nenhum cliente encontrado."}
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {list.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 px-4 py-3">
              <Link
                to="/clientes/$customerId"
                params={{ customerId: c.id }}
                className="flex min-w-0 flex-1 items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.totals.lastMovementAt ? `Última mov.: ${formatDateBR(c.totals.lastMovementAt)}` : "Sem movimentações"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      c.totals.balanceCents > 0 ? "text-debt" : "text-paid"
                    }`}
                  >
                    {formatCurrency(c.totals.balanceCents)}
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
              {c.totals.balanceCents > 0 && (
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className="h-9 w-9 shrink-0"
                  onClick={() => setPayCustomerId(c.id)}
                  aria-label={`Registrar pagamento de ${c.name}`}
                >
                  <Wallet className="h-4 w-4 text-paid" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <PaymentDialog
        open={Boolean(payCustomerId)}
        onOpenChange={(o) => !o && setPayCustomerId(null)}
        customers={data.customers}
        defaultCustomerId={payCustomerId ?? undefined}
      />
    </div>
  );
}