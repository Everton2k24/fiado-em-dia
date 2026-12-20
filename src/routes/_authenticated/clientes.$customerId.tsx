import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Edit2, Phone, RotateCcw, ShoppingBag, UserCheck, UserX, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { fiadoDataQueryOptions, requireCompanyView, updateCustomer, userAccessQueryOptions, type TransactionRow } from "@/lib/fiado-queries";
import { useActiveCompany } from "@/hooks/use-active-company";
import { formatCurrency, formatDateTimeBR, paymentMethodLabel } from "@/lib/format";
import { CustomerFormDialog } from "@/components/CustomerFormDialog";
import { PaymentDialog, PurchaseDialog, ReversalDialog } from "@/components/TransactionDialogs";

export const Route = createFileRoute("/_authenticated/clientes/$customerId")({
  head: () => ({
    meta: [
      { title: "Ficha do Cliente — MeuCaixa" },
      { name: "description", content: "Saldo e histórico individual do cliente." },
      { property: "og:title", content: "Ficha do Cliente — MeuCaixa" },
      { property: "og:description", content: "Saldo e histórico individual do cliente." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    const access = await context.queryClient.ensureQueryData(userAccessQueryOptions());
    await context.queryClient.ensureQueryData(fiadoDataQueryOptions(access?.activeCompanyId ?? null));
  },
  beforeLoad: ({ context }) => requireCompanyView(context),
  component: CustomerDetailPage,
});

function CustomerDetailPage() {
  const { customerId } = Route.useParams();
  const queryClient = useQueryClient();
  const { companyId } = useActiveCompany();
  const { data } = useSuspenseQuery(fiadoDataQueryOptions(companyId));
  const [editOpen, setEditOpen] = useState(false);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [reversingTx, setReversingTx] = useState<TransactionRow | null>(null);
  const [toggling, setToggling] = useState(false);

  const customer = data.customers.find((c) => c.id === customerId);
  const customerTxs = data.transactions.filter((t) => t.customer_id === customerId);

  if (!customer) {
    return (
      <div className="space-y-4">
        <Link to="/clientes" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
          <ArrowLeft className="h-4 w-4" />
          Voltar para clientes
        </Link>
        <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Cliente não encontrado.
        </div>
      </div>
    );
  }

  async function handleToggleStatus() {
    if (!customer || toggling) return;
    setToggling(true);
    const nextStatus = customer.status === "active" ? "inactive" : "active";
    try {
      await updateCustomer(customer.id, {
        name: customer.name,
        phone: customer.phone,
        identifier: customer.identifier,
        notes: customer.notes,
        status: nextStatus,
      });
      toast.success(nextStatus === "inactive" ? "Cliente inativado." : "Cliente reativado.");
      await queryClient.invalidateQueries({ queryKey: ["fiado-data"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao alterar situação.");
    } finally {
      setToggling(false);
    }
  }

  return (
    <div className="space-y-5">
      <Link to="/clientes" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" />
        Clientes
      </Link>

      <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">{customer.name}</h1>
              {customer.status === "inactive" && (
                <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Inativo</span>
              )}
            </div>
            {customer.phone && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Phone className="h-3.5 w-3.5" />
                {customer.phone}
              </p>
            )}
            {customer.identifier && <p className="mt-0.5 text-xs text-muted-foreground">{customer.identifier}</p>}
            {customer.notes && <p className="mt-2 text-xs text-muted-foreground">{customer.notes}</p>}
          </div>
          <div className="flex shrink-0 gap-1.5">
            <Button type="button" size="icon" variant="outline" onClick={() => setEditOpen(true)} aria-label="Editar cliente">
              <Edit2 className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              onClick={handleToggleStatus}
              disabled={toggling}
              aria-label={customer.status === "active" ? "Inativar cliente" : "Reativar cliente"}
            >
              {customer.status === "active" ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        <div className="mt-4 rounded-lg bg-secondary/70 p-3.5">
          <p className="text-xs text-muted-foreground">Saldo devedor atual</p>
          <p
            className={`mt-0.5 text-2xl font-bold tabular-nums ${
              customer.totals.balanceCents > 0 ? "text-debt" : "text-paid"
            }`}
          >
            {formatCurrency(customer.totals.balanceCents)}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-2.5 text-xs">
            <div>
              <span className="text-muted-foreground">Total de compras</span>
              <p className="font-semibold tabular-nums">{formatCurrency(customer.totals.totalPurchasesCents)}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Total de pagamentos</span>
              <p className="font-semibold tabular-nums">{formatCurrency(customer.totals.totalPaymentsCents)}</p>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Button type="button" className="h-11 gap-2" onClick={() => setPurchaseOpen(true)}>
            <ShoppingBag className="h-4 w-4" />
            Registrar compra
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-11 gap-2"
            onClick={() => setPaymentOpen(true)}
            disabled={customer.totals.balanceCents <= 0}
          >
            <Wallet className="h-4 w-4 text-paid" />
            Registrar pagamento
          </Button>
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-base font-bold">Histórico ({customerTxs.length})</h2>
        {customerTxs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
            Nenhuma movimentação registrada para este cliente.
          </div>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {customerTxs.map((tx) => (
              <li key={tx.id} className="flex items-start justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold">
                      {tx.type === "purchase"
                        ? "Compra"
                        : tx.type === "payment"
                          ? `Pagamento • ${paymentMethodLabel(tx.payment_method)}`
                          : "Estorno"}
                    </span>
                    {tx.status === "reversed" && (
                      <span className="rounded bg-reversal-soft px-1.5 py-0.5 text-[10px] font-medium text-reversal">
                        Estornado
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatDateTimeBR(tx.occurred_at)} • por {tx.creator_name}
                  </p>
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
      </section>

      <CustomerFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        existingCustomers={data.customers}
        customer={customer}
      />
      <PurchaseDialog
        open={purchaseOpen}
        onOpenChange={setPurchaseOpen}
        customers={data.customers}
        defaultCustomerId={customer.id}
      />
      <PaymentDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        customers={data.customers}
        defaultCustomerId={customer.id}
      />
      <ReversalDialog transaction={reversingTx} onOpenChange={(o) => !o && setReversingTx(null)} />
    </div>
  );
}