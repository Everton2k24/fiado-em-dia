import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  createPayment,
  createPurchase,
  createReversal,
  type CustomerWithTotals,
  type TransactionRow,
} from "@/lib/fiado-queries";
import {
  formatCurrency,
  formatDateTimeBR,
  parseCurrencyInput,
  PAYMENT_METHODS,
  type PaymentMethod,
} from "@/lib/format";

interface PurchaseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customers: CustomerWithTotals[];
  defaultCustomerId?: string;
}

export function PurchaseDialog({ open, onOpenChange, customers, defaultCustomerId }: PurchaseDialogProps) {
  const queryClient = useQueryClient();
  const [customerId, setCustomerId] = useState(defaultCustomerId ?? "");
  const [amountRaw, setAmountRaw] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [requestId, setRequestId] = useState("");

  useEffect(() => {
    if (open) {
      setCustomerId(defaultCustomerId ?? "");
      setAmountRaw("");
      setDescription("");
      setRequestId(crypto.randomUUID());
    }
  }, [open, defaultCustomerId]);

  const activeCustomers = customers.filter((c) => c.status === "active" || c.id === customerId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customerId) {
      toast.error("Selecione o cliente.");
      return;
    }
    const amountCents = parseCurrencyInput(amountRaw);
    if (!amountCents) {
      toast.error("Informe um valor válido maior que zero.");
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      await createPurchase({ customerId, amountCents, description, clientRequestId: requestId });
      toast.success(`Compra de ${formatCurrency(amountCents)} registrada.`);
      await queryClient.invalidateQueries({ queryKey: ["fiado-data"] });
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao registrar compra.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar compra no fiado</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="purchase-customer">Cliente *</Label>
            <select
              id="purchase-customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              disabled={Boolean(defaultCustomerId)}
              className="flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-70"
              required
            >
              <option value="">Selecione um cliente...</option>
              {activeCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.totals.balanceCents > 0 ? `(${formatCurrency(c.totals.balanceCents)})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="purchase-amount">Valor (R$) *</Label>
            <Input
              id="purchase-amount"
              inputMode="decimal"
              value={amountRaw}
              onChange={(e) => setAmountRaw(e.target.value)}
              placeholder="0,00"
              className="h-12 text-lg font-semibold tabular-nums"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="purchase-desc">Descrição / observação (opcional)</Label>
            <Input
              id="purchase-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: 2 fardos de cerveja + gelo"
            />
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Registrando..." : "Confirmar compra"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface PaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customers: CustomerWithTotals[];
  defaultCustomerId?: string | undefined;
}

export function PaymentDialog({ open, onOpenChange, customers, defaultCustomerId }: PaymentDialogProps) {
  const queryClient = useQueryClient();
  const [customerId, setCustomerId] = useState(defaultCustomerId ?? "");
  const [amountRaw, setAmountRaw] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("dinheiro");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [requestId, setRequestId] = useState("");

  useEffect(() => {
    if (open) {
      setCustomerId(defaultCustomerId ?? "");
      setAmountRaw("");
      setMethod("dinheiro");
      setDescription("");
      setRequestId(crypto.randomUUID());
    }
  }, [open, defaultCustomerId]);

  const customersWithDebt = customers.filter((c) => c.totals.balanceCents > 0 || c.id === defaultCustomerId);
  const selected = customers.find((c) => c.id === customerId);
  const currentBalance = selected?.totals.balanceCents ?? 0;

  function fillFullBalance() {
    if (currentBalance > 0) {
      setAmountRaw((currentBalance / 100).toFixed(2).replace(".", ","));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customerId) {
      toast.error("Selecione o cliente.");
      return;
    }
    const amountCents = parseCurrencyInput(amountRaw);
    if (!amountCents) {
      toast.error("Informe um valor válido maior que zero.");
      return;
    }
    if (amountCents > currentBalance) {
      toast.error(`O pagamento não pode ultrapassar o saldo de ${formatCurrency(currentBalance)}.`);
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      await createPayment({
        customerId,
        amountCents,
        paymentMethod: method,
        description,
        clientRequestId: requestId,
      });
      toast.success(`Pagamento de ${formatCurrency(amountCents)} registrado.`);
      await queryClient.invalidateQueries({ queryKey: ["fiado-data"] });
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao registrar pagamento.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar pagamento</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="pay-customer">Cliente *</Label>
            <select
              id="pay-customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              disabled={Boolean(defaultCustomerId)}
              className="flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-70"
              required
            >
              <option value="">Selecione um cliente...</option>
              {customersWithDebt.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — Saldo: {formatCurrency(c.totals.balanceCents)}
                </option>
              ))}
            </select>
          </div>

          {selected && (
            <div className="flex items-center justify-between rounded-lg bg-secondary px-3.5 py-2.5">
              <div>
                <p className="text-xs text-muted-foreground">Saldo atual</p>
                <p className="text-base font-bold tabular-nums text-debt">{formatCurrency(currentBalance)}</p>
              </div>
              {currentBalance > 0 && (
                <Button type="button" size="sm" variant="outline" onClick={fillFullBalance}>
                  Quitar tudo
                </Button>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="pay-amount">Valor recebido (R$) *</Label>
            <Input
              id="pay-amount"
              inputMode="decimal"
              value={amountRaw}
              onChange={(e) => setAmountRaw(e.target.value)}
              placeholder="0,00"
              className="h-12 text-lg font-semibold tabular-nums"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label>Forma de pagamento *</Label>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_METHODS.map((pm) => (
                <button
                  key={pm.value}
                  type="button"
                  onClick={() => setMethod(pm.value)}
                  className={`h-10 rounded-md border text-sm font-medium transition-colors ${
                    method === pm.value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:bg-secondary"
                  }`}
                >
                  {pm.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay-desc">Observação (opcional)</Label>
            <Input
              id="pay-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Pago no balcão"
            />
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving || currentBalance <= 0}>
              {saving ? "Registrando..." : "Confirmar pagamento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ReversalDialogProps {
  transaction: TransactionRow | null;
  onOpenChange: (open: boolean) => void;
}

export function ReversalDialog({ transaction, onOpenChange }: ReversalDialogProps) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [requestId, setRequestId] = useState("");

  useEffect(() => {
    if (transaction) {
      setReason("");
      setRequestId(crypto.randomUUID());
    }
  }, [transaction]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!transaction) return;
    if (reason.trim().length < 3) {
      toast.error("Informe o motivo do estorno.");
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      await createReversal({
        originalTransactionId: transaction.id,
        customerId: transaction.customer_id,
        amountCents: transaction.amount_cents,
        reason,
        clientRequestId: requestId,
      });
      toast.success("Estorno registrado. O saldo foi recalculado.");
      await queryClient.invalidateQueries({ queryKey: ["fiado-data"] });
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao registrar estorno.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={Boolean(transaction)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Estornar lançamento</DialogTitle>
        </DialogHeader>
        {transaction && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/50 p-3 text-sm">
              <p className="font-medium">
                {transaction.type === "purchase" ? "Compra" : "Pagamento"} —{" "}
                <span className="tabular-nums">{formatCurrency(transaction.amount_cents)}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {transaction.customer_name} • {formatDateTimeBR(transaction.occurred_at)}
              </p>
              {transaction.description && (
                <p className="mt-1 text-xs text-muted-foreground">{transaction.description}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rev-reason">Justificativa do estorno *</Label>
              <Textarea
                id="rev-reason"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex.: Valor lançado errado ou cliente incorreto"
                required
              />
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                Cancelar
              </Button>
              <Button type="submit" variant="destructive" disabled={saving}>
                {saving ? "Estornando..." : "Confirmar estorno"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}