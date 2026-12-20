import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fiadoDataQueryOptions, requireCompanyView, userAccessQueryOptions, type TransactionRow } from "@/lib/fiado-queries";
import { useActiveCompany } from "@/hooks/use-active-company";
import { formatCurrency, formatDateTimeBR, parseCurrencyInput, paymentMethodLabel } from "@/lib/format";
import { ReversalDialog } from "@/components/TransactionDialogs";

export const Route = createFileRoute("/_authenticated/historico")({
  head: () => ({
    meta: [
      { title: "Histórico — MeuCaixa" },
      { name: "description", content: "Histórico completo de compras, pagamentos e estornos." },
      { property: "og:title", content: "Histórico — MeuCaixa" },
      { property: "og:description", content: "Histórico completo de compras, pagamentos e estornos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    const access = await context.queryClient.ensureQueryData(userAccessQueryOptions());
    await context.queryClient.ensureQueryData(fiadoDataQueryOptions(access?.activeCompanyId ?? null));
  },
  beforeLoad: ({ context }) => requireCompanyView(context),
  component: HistoricoPage,
});

function HistoricoPage() {
  const { companyId } = useActiveCompany();
  const { data } = useSuspenseQuery(fiadoDataQueryOptions(companyId));
  const [customerId, setCustomerId] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "purchase" | "payment" | "reversal">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minAmountRaw, setMinAmountRaw] = useState("");
  const [reversingTx, setReversingTx] = useState<TransactionRow | null>(null);

  const filtered = useMemo(() => {
    const minCents = parseCurrencyInput(minAmountRaw);
    const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00-03:00`).getTime() : null;
    const toMs = dateTo ? new Date(`${dateTo}T23:59:59-03:00`).getTime() : null;

    return data.transactions.filter((tx) => {
      if (customerId && tx.customer_id !== customerId) return false;
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;
      if (minCents && tx.amount_cents < minCents) return false;
      const txMs = new Date(tx.occurred_at).getTime();
      if (fromMs && txMs < fromMs) return false;
      if (toMs && txMs > toMs) return false;
      return true;
    });
  }, [data.transactions, customerId, typeFilter, dateFrom, dateTo, minAmountRaw]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Histórico</h1>
        <p className="text-xs text-muted-foreground">{filtered.length} movimentações</p>
      </div>

      <section className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-3.5 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="hist-customer" className="text-xs">Cliente</Label>
          <select
            id="hist-customer"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-2.5 text-sm"
          >
            <option value="">Todos os clientes</option>
            {data.customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="hist-type" className="text-xs">Tipo</Label>
          <select
            id="hist-type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-2.5 text-sm"
          >
            <option value="all">Todos</option>
            <option value="purchase">Compras</option>
            <option value="payment">Pagamentos</option>
            <option value="reversal">Estornos</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="hist-from" className="text-xs">De</Label>
            <Input id="hist-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-10" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="hist-to" className="text-xs">Até</Label>
            <Input id="hist-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-10" />
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="hist-min" className="text-xs">Valor mínimo (R$)</Label>
          <Input
            id="hist-min"
            inputMode="decimal"
            value={minAmountRaw}
            onChange={(e) => setMinAmountRaw(e.target.value)}
            placeholder="0,00"
            className="h-10 tabular-nums"
          />
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Nenhuma movimentação encontrada para os filtros selecionados.
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {filtered.map((tx) => (
            <li key={tx.id} className="flex items-start justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <Link
                  to="/clientes/$customerId"
                  params={{ customerId: tx.customer_id }}
                  className="block truncate text-sm font-semibold hover:text-primary hover:underline"
                >
                  {tx.customer_name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {tx.type === "purchase"
                    ? "Compra"
                    : tx.type === "payment"
                      ? `Pagamento (${paymentMethodLabel(tx.payment_method)})`
                      : "Estorno"}
                  {" • "}
                  {formatDateTimeBR(tx.occurred_at)}
                </p>
                <p className="text-[11px] text-muted-foreground">Responsável: {tx.creator_name}</p>
                {tx.description && <p className="mt-1 text-xs text-foreground/80">{tx.description}</p>}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span
                  className={`text-sm font-bold tabular-nums ${
                    tx.status === "reversed"
                      ? "line-through text-muted-foreground"
                      : tx.type === "purchase"
                        ? "text-debt"
                        : tx.type === "payment"
                          ? "text-paid"
                          : "text-reversal"
                  }`}
                >
                  {tx.balance_effect_cents > 0 ? "+" : "-"}
                  {formatCurrency(tx.amount_cents)}
                </span>
                {tx.type !== "reversal" && tx.status === "active" && (
                  <button
                    type="button"
                    onClick={() => setReversingTx(tx)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-destructive"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Estornar
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <ReversalDialog transaction={reversingTx} onOpenChange={(o) => !o && setReversingTx(null)} />
    </div>
  );
}