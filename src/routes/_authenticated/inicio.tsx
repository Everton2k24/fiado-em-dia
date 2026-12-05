import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, Plus, RotateCcw, ShoppingBag, UserPlus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fiadoDataQueryOptions } from "@/lib/fiado-queries";
import { formatCurrency, formatDateTimeBR, paymentMethodLabel } from "@/lib/format";
import { CustomerFormDialog } from "@/components/CustomerFormDialog";
import { PaymentDialog, PurchaseDialog } from "@/components/TransactionDialogs";

export const Route = createFileRoute("/_authenticated/inicio")({
  head: () => ({
    meta: [
      { title: "Início — LF Controle de Fiado" },
      { name: "description", content: "Resumo geral do fiado da LF Bebidas." },
      { property: "og:title", content: "Início — LF Controle de Fiado" },
      { property: "og:description", content: "Resumo geral do fiado da LF Bebidas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(fiadoDataQueryOptions()),
  component: InicioPage,
});

type PeriodKey = "today" | "7d" | "30d" | "month";

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "today", label: "Hoje" },
  { key: "7d", label: "7 dias" },
  { key: "30d", label: "30 dias" },
  { key: "month", label: "Mês atual" },
];

function getPeriodStart(key: PeriodKey): Date {
  const now = new Date();
  if (key === "today") return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (key === "7d") return new Date(now.getTime() - 7 * 86_400_000);
  if (key === "30d") return new Date(now.getTime() - 30 * 86_400_000);
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

function InicioPage() {
  const navigate = useNavigate();
  const { data } = useSuspenseQuery(fiadoDataQueryOptions());
  const [period, setPeriod] = useState<PeriodKey>("30d");
  const [customerOpen, setCustomerOpen] = useState(false);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);

  const stats = useMemo(() => {
    const totalCustomers = data.customers.length;
    const pendingCustomers = data.customers.filter((c) => c.totals.balanceCents > 0);
    const totalPendingCents = pendingCustomers.reduce((sum, c) => sum + c.totals.balanceCents, 0);
    const start = getPeriodStart(period).getTime();
    const paymentsInPeriodCents = data.transactions
      .filter((t) => t.type === "payment" && t.status === "active" && new Date(t.occurred_at).getTime() >= start)
      .reduce((sum, t) => sum + t.amount_cents, 0);

    return {
      totalCustomers,
      pendingCount: pendingCustomers.length,
      totalPendingCents,
      paymentsInPeriodCents,
    };
  }, [data, period]);

  const recentTxs = data.transactions.slice(0, 8);

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <p className="text-xs font-medium text-muted-foreground">Total pendente no fiado</p>
        <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-debt">
          {formatCurrency(stats.totalPendingCents)}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3.5 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Clientes cadastrados</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums">{stats.totalCustomers}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Com saldo pendente</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums">{stats.pendingCount}</p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs text-muted-foreground">Pagamentos recebidos</p>
            <p className="text-xl font-bold tabular-nums text-paid">{formatCurrency(stats.paymentsInPeriodCents)}</p>
          </div>
          <div className="flex flex-wrap gap-1">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  period === p.key
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-accent"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-3 gap-2.5" aria-label="Atalhos rápidos">
        <Button
          type="button"
          variant="outline"
          onClick={() => setCustomerOpen(true)}
          className="flex h-auto flex-col gap-1.5 py-3.5 text-xs font-medium"
        >
          <UserPlus className="h-5 w-5 text-primary" />
          <span>Novo cliente</span>
        </Button>
        <Button
          type="button"
          onClick={() => setPurchaseOpen(true)}
          className="flex h-auto flex-col gap-1.5 py-3.5 text-xs font-medium"
        >
          <ShoppingBag className="h-5 w-5" />
          <span>Nova compra</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setPaymentOpen(true)}
          className="flex h-auto flex-col gap-1.5 py-3.5 text-xs font-medium"
        >
          <Wallet className="h-5 w-5 text-paid" />
          <span>Pagamento</span>
        </Button>
      </section>

      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Movimentações recentes</h2>
          <Link to="/historico" className="text-xs font-medium text-primary hover:underline">
            Ver tudo
          </Link>
        </div>

        {recentTxs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center">
            <p className="text-sm font-medium text-foreground">Nenhuma movimentação registrada ainda.</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Cadastre um cliente e registre a primeira compra no fiado para começar.
            </p>
            <Button type="button" size="sm" className="mt-4 gap-1.5" onClick={() => setCustomerOpen(true)}>
              <Plus className="h-4 w-4" />
              Cadastrar cliente
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {recentTxs.map((tx) => (
              <li key={tx.id}>
                <Link
                  to="/clientes/$customerId"
                  params={{ customerId: tx.customer_id }}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        tx.type === "purchase"
                          ? "bg-debt-soft text-debt"
                          : tx.type === "payment"
                            ? "bg-paid-soft text-paid"
                            : "bg-reversal-soft text-reversal"
                      }`}
                    >
                      {tx.type === "purchase" ? (
                        <ArrowUpRight className="h-4 w-4" />
                      ) : tx.type === "payment" ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <RotateCcw className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{tx.customer_name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {tx.type === "purchase"
                          ? "Compra"
                          : tx.type === "payment"
                            ? `Pagamento (${paymentMethodLabel(tx.payment_method)})`
                            : "Estorno"}
                        {" • "}
                        {formatDateTimeBR(tx.occurred_at)}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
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
                    </p>
                    {tx.status === "reversed" && <span className="text-[10px] text-muted-foreground">Estornado</span>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CustomerFormDialog
        open={customerOpen}
        onOpenChange={setCustomerOpen}
        existingCustomers={data.customers}
        onSaved={(id) => void navigate({ to: "/clientes/$customerId", params: { customerId: id } })}
      />
      <PurchaseDialog open={purchaseOpen} onOpenChange={setPurchaseOpen} customers={data.customers} />
      <PaymentDialog open={paymentOpen} onOpenChange={setPaymentOpen} customers={data.customers} />
    </div>
  );
}