import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { salesQueryOptions, updateSale, type SaleRow } from "@/lib/platform-queries";
import { requireCompanyView } from "@/lib/fiado-queries";
import { isInPeriod, type PeriodFilter } from "@/lib/period-utils";
import { formatCurrency, formatDateTimeBR } from "@/lib/format";
import { useActiveCompany } from "@/hooks/use-active-company";
import { NoCompany } from "@/components/NoCompany";
import { PeriodTabs } from "@/components/PeriodTabs";
import { pageHead } from "@/components/PageHead";

export const Route = createFileRoute("/_authenticated/vendas")({
  head: pageHead("Vendas", "Histórico de vendas, formas de pagamento e gráficos por período."),
  beforeLoad: ({ context }) => requireCompanyView(context),
  component: VendasPage,
});

const METHOD_LABEL: Record<string, string> = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão", fiado: "Fiado" };

function VendasPage() {
  const { companyId } = useActiveCompany();
  const qc = useQueryClient();
  const { data: sales = [] } = useQuery(salesQueryOptions(companyId));
  const [period, setPeriod] = useState<PeriodFilter>("dia");
  const [editing, setEditing] = useState<SaleRow | null>(null);
  const [notes, setNotes] = useState("");

  const filtered = useMemo(() => sales.filter((s) => isInPeriod(s.occurred_at, period)), [sales, period]);
  const active = filtered.filter((s) => s.status === "active");
  const total = active.reduce((a, s) => a + s.total_cents, 0);
  const byMethod = useMemo(() => {
    const m: Record<string, number> = { dinheiro: 0, pix: 0, cartao: 0, fiado: 0 };
    for (const s of active) for (const p of s.payments) m[p.method] = (m[p.method] ?? 0) + p.amount_cents;
    return m;
  }, [active]);
  const max = Math.max(1, ...Object.values(byMethod));

  const save = useMutation({
    mutationFn: (status: "active" | "cancelled") => updateSale({ id: editing?.id ?? "", notes, status }),
    onSuccess: () => { toast.success("Venda atualizada"); setEditing(null); void qc.invalidateQueries({ queryKey: ["sales", companyId] }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  if (!companyId) return <NoCompany />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Vendas</h1>
      <PeriodTabs value={period} onChange={setPeriod} />
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Faturamento" value={formatCurrency(total)} />
        <Stat label="Vendas" value={String(active.length)} />
        <Stat label="Ticket médio" value={formatCurrency(active.length ? Math.round(total / active.length) : 0)} />
      </div>
      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">Por forma de pagamento</h2>
        {Object.entries(byMethod).map(([k, v]) => (
          <div key={k} className="grid grid-cols-[80px_minmax(0,1fr)_auto] items-center gap-2 text-sm">
            <span>{METHOD_LABEL[k]}</span>
            <div className="h-3 rounded-full bg-secondary"><div className="h-3 rounded-full bg-primary" style={{ width: `${(v / max) * 100}%` }} /></div>
            <span className="font-medium">{formatCurrency(v)}</span>
          </div>
        ))}
      </div>
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {filtered.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhuma venda no período.</p>}
        {filtered.map((s) => (
          <button key={s.id} onClick={() => { setEditing(s); setNotes(s.notes ?? ""); }} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 p-3 text-left hover:bg-secondary">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{s.mode === "quick" ? "Venda rápida" : s.items.map((i) => `${i.quantity}× ${i.product_name}`).join(", ")}</p>
              <p className="truncate text-xs text-muted-foreground">{formatDateTimeBR(s.occurred_at)} · {s.payments.map((p) => METHOD_LABEL[p.method]).join(" + ")}</p>
            </div>
            <span className={`font-semibold ${s.status === "cancelled" ? "text-muted-foreground line-through" : ""}`}>{formatCurrency(s.total_cents)}</span>
          </button>
        ))}
      </div>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Venda de {editing ? formatCurrency(editing.total_cents) : ""}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3 text-sm">
              {editing.items.map((i) => <p key={i.id}>{i.quantity}× {i.product_name} — {formatCurrency(i.subtotal_cents)}</p>)}
              {editing.payments.map((p) => <p key={p.id} className="text-muted-foreground">{METHOD_LABEL[p.method]}: {formatCurrency(p.amount_cents)}{p.change_cents ? ` (troco ${formatCurrency(p.change_cents)})` : ""}</p>)}
              <Input placeholder="Observação" value={notes} onChange={(e) => setNotes(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={() => save.mutate(editing.status)} disabled={save.isPending}>Salvar</Button>
                <Button variant="outline" onClick={() => save.mutate(editing.status === "active" ? "cancelled" : "active")} disabled={save.isPending}>
                  {editing.status === "active" ? "Cancelar venda" : "Reativar venda"}
                </Button>
              </div>
              {editing.payments.some((p) => p.method === "fiado") && <p className="text-xs text-muted-foreground">Fiado desta venda deve ser estornado na ficha do cliente, se necessário.</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-border bg-card p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="truncate text-base font-bold">{value}</p></div>;
}
