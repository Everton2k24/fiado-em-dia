import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createFinancialEntry, deleteFinancialEntry, financialEntriesQueryOptions, salesQueryOptions } from "@/lib/platform-queries";
import { fiadoDataQueryOptions, requireCompanyView } from "@/lib/fiado-queries";
import { computeFinancialClosure, isInPeriod, type PeriodFilter } from "@/lib/period-utils";
import { formatCurrency, formatDateBR, parseCurrencyInput } from "@/lib/format";
import { useActiveCompany } from "@/hooks/use-active-company";
import { NoCompany } from "@/components/NoCompany";
import { PeriodTabs } from "@/components/PeriodTabs";
import { pageHead } from "@/components/PageHead";

export const Route = createFileRoute("/_authenticated/financeiro")({
  head: pageHead("Financeiro", "Entradas, despesas e fechamentos diário, quinzenal, mensal e anual."),
  beforeLoad: ({ context }) => requireCompanyView(context),
  component: FinanceiroPage,
});

function FinanceiroPage() {
  const { companyId } = useActiveCompany();
  const qc = useQueryClient();
  const { data: sales = [] } = useQuery(salesQueryOptions(companyId));
  const { data: entries = [] } = useQuery(financialEntriesQueryOptions(companyId));
  const { data: fiado } = useQuery({ ...fiadoDataQueryOptions(companyId), enabled: Boolean(companyId) });
  const [period, setPeriod] = useState<PeriodFilter>("mes");
  const [form, setForm] = useState({ type: "expense" as "income" | "expense", description: "", category: "", amount: "" });

  const closure = useMemo(() => {
    const txs = fiado?.transactions ?? [];
    return computeFinancialClosure({
      sales: sales.filter((s) => isInPeriod(s.occurred_at, period)),
      entries: entries.filter((e) => isInPeriod(e.occurred_at, period)),
      fiadoPaymentsCents: txs.filter((t) => t.type === "payment" && t.status === "active" && isInPeriod(t.occurred_at, period)).reduce((a, t) => a + t.amount_cents, 0),
      fiadoOpenBalanceCents: (fiado?.customers ?? []).reduce((a, c) => a + Math.max(0, c.totals.balanceCents), 0),
    });
  }, [sales, entries, fiado, period]);

  const periodEntries = entries.filter((e) => isInPeriod(e.occurred_at, period));
  const invalidate = () => void qc.invalidateQueries({ queryKey: ["financial-entries", companyId] });

  const add = useMutation({
    mutationFn: async () => {
      const cents = parseCurrencyInput(form.amount);
      if (!companyId || !form.description.trim() || !cents) throw new Error("Informe descrição e valor.");
      await createFinancialEntry({ companyId, type: form.type, category: form.category, description: form.description, amountCents: cents });
    },
    onSuccess: () => { toast.success("Lançamento registrado"); setForm({ ...form, description: "", amount: "" }); invalidate(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });
  const del = useMutation({ mutationFn: deleteFinancialEntry, onSuccess: invalidate });

  if (!companyId) return <NoCompany />;

  const rows: [string, number, string?][] = [
    ["Vendas brutas", closure.grossSalesCents],
    ["Custo estimado dos produtos", -closure.estimatedCostCents],
    ["Entradas manuais", closure.manualIncomeCents],
    ["Despesas", -closure.expensesCents],
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Financeiro</h1>
      <PeriodTabs value={period} onChange={setPeriod} />
      <div className="space-y-2 rounded-xl border border-border bg-card p-4 text-sm">
        <h2 className="font-semibold">Fechamento</h2>
        {rows.map(([l, v]) => <div key={l} className="flex justify-between"><span className="text-muted-foreground">{l}</span><span>{formatCurrency(v)}</span></div>)}
        <div className="flex justify-between border-t border-border pt-2 text-base font-bold"><span>Resultado estimado</span><span>{formatCurrency(closure.estimatedProfitCents)}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Fiado recebido no período</span><span>{formatCurrency(closure.fiadoPaymentsCents)}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Fiado em aberto (total)</span><span>{formatCurrency(closure.fiadoOpenBalanceCents)}</span></div>
        <p className="text-xs text-muted-foreground">Vendas rápidas não têm custo de produto, então o resultado é uma estimativa.</p>
      </div>
      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Novo lançamento</h2>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-secondary p-1">
          {(["expense", "income"] as const).map((t) => (
            <button key={t} onClick={() => setForm({ ...form, type: t })} className={`rounded-md py-1.5 text-sm ${form.type === t ? "bg-card shadow-xs" : "text-muted-foreground"}`}>{t === "expense" ? "Despesa" : "Entrada"}</button>
          ))}
        </div>
        <Input placeholder="Descrição (ex.: conta de luz)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="Categoria" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          <Input inputMode="decimal" placeholder="Valor 0,00" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </div>
        <Button className="w-full" disabled={add.isPending} onClick={() => add.mutate()}>Registrar</Button>
      </div>
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {periodEntries.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhum lançamento no período.</p>}
        {periodEntries.map((e) => (
          <div key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 p-3">
            <div className="min-w-0"><p className="truncate text-sm font-medium">{e.description}</p><p className="text-xs text-muted-foreground">{e.category} · {formatDateBR(e.occurred_at)}</p></div>
            <span className={`text-sm font-semibold ${e.type === "expense" ? "text-destructive" : "text-primary"}`}>{e.type === "expense" ? "-" : "+"}{formatCurrency(e.amount_cents)}</span>
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => del.mutate(e.id)}><Trash2 className="h-3 w-3" /></Button>
          </div>
        ))}
      </div>
    </div>
  );
}
