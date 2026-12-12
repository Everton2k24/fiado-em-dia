import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createCustomer, createPurchase, updateCustomer, type CustomerWithTotals } from "@/lib/fiado-queries";
import { findPotentialDuplicates, parseCurrencyInput } from "@/lib/format";

interface CustomerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingCustomers: CustomerWithTotals[];
  customer?: CustomerWithTotals | null;
  onSaved?: (customerId: string) => void;
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  existingCustomers,
  customer,
  onSaved,
}: CustomerFormDialogProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [notes, setNotes] = useState("");
  const [initialDebt, setInitialDebt] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(customer?.name ?? "");
      setPhone(customer?.phone ?? "");
      setIdentifier(customer?.identifier ?? "");
      setNotes(customer?.notes ?? "");
      setInitialDebt("");
    }
  }, [open, customer]);

  const duplicates = useMemo(
    () => findPotentialDuplicates(name, phone, existingCustomers, customer?.id),
    [name, phone, existingCustomers, customer?.id],
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Informe o nome do cliente (mínimo 2 caracteres).");
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      if (customer) {
        await updateCustomer(customer.id, { name, phone, identifier, notes });
        toast.success("Cadastro atualizado.");
        await queryClient.invalidateQueries({ queryKey: ["fiado-data"] });
        onOpenChange(false);
        onSaved?.(customer.id);
      } else {
        const initialDebtCents = initialDebt.trim() ? parseCurrencyInput(initialDebt) : null;
        if (initialDebt.trim() && initialDebtCents === null) {
          toast.error("Dívida inicial inválida. Informe um valor como 120,00 ou deixe em branco.");
          setSaving(false);
          return;
        }
        const created = await createCustomer({ name, phone, identifier, notes });
        if (initialDebtCents) {
          try {
            await createPurchase({
              customerId: created.id,
              amountCents: initialDebtCents,
              description: "Dívida inicial (saldo trazido do caderno)",
              clientRequestId: crypto.randomUUID(),
            });
            toast.success("Cliente cadastrado com a dívida inicial.");
          } catch {
            toast.error(
              "Cliente criado, mas a dívida inicial não foi registrada. Lance a compra na aba Fiado.",
            );
          }
        } else {
          toast.success("Cliente cadastrado.");
        }
        await queryClient.invalidateQueries({ queryKey: ["fiado-data"] });
        onOpenChange(false);
        onSaved?.(created.id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar o cliente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{customer ? "Editar cliente" : "Novo cliente"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cust-name">Nome *</Label>
            <Input
              id="cust-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: João da Silva"
              autoFocus
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cust-phone">Telefone (opcional)</Label>
            <Input
              id="cust-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(00) 90000-0000"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cust-id">Identificador complementar (opcional)</Label>
            <Input
              id="cust-id"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Ex.: Apelido, endereço ou página da pasta"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cust-notes">Observações (opcional)</Label>
            <Textarea
              id="cust-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anotações úteis sobre o cliente"
            />
          </div>

          {!customer && (
            <div className="space-y-1.5">
              <Label htmlFor="cust-debt">Dívida inicial (opcional)</Label>
              <Input
                id="cust-debt"
                inputMode="decimal"
                value={initialDebt}
                onChange={(e) => setInitialDebt(e.target.value)}
                placeholder="Ex.: 120,00"
              />
              <p className="text-xs text-muted-foreground">
                Valor que o cliente já deve (ex.: saldo trazido do caderno). O saldo dele já começa com esse valor.
              </p>
            </div>
          )}

          {duplicates.length > 0 && (
            <div className="flex gap-2.5 rounded-lg border border-debt/30 bg-debt-soft p-3 text-xs text-debt">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Possível cadastro duplicado:</p>
                <ul className="mt-1 space-y-0.5">
                  {duplicates.slice(0, 3).map((d) => (
                    <li key={d.id}>
                      {d.name} {d.phone ? `— ${d.phone}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Salvando..." : customer ? "Salvar alterações" : "Cadastrar cliente"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}