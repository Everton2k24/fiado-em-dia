import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, ScanBarcode, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSale, productsQueryOptions, type ProductRow } from "@/lib/platform-queries";
import { fiadoDataQueryOptions, requireCompanyView } from "@/lib/fiado-queries";
import { computeCashChange, computeSplitPaymentBalance } from "@/lib/period-utils";
import { formatCurrency, normalizeText, parseCurrencyInput } from "@/lib/format";
import { useActiveCompany } from "@/hooks/use-active-company";
import { NoCompany } from "@/components/NoCompany";
import { pageHead } from "@/components/PageHead";

export const Route = createFileRoute("/_authenticated/caixa")({
  head: pageHead("Caixa", "Registro de vendas rápido ou detalhado com pagamento dividido."),
  beforeLoad: ({ context }) => requireCompanyView(context),
  component: CaixaPage,
});

type Method = "dinheiro" | "pix" | "cartao" | "fiado";
const METHODS: { value: Method; label: string }[] = [
  { value: "dinheiro", label: "Dinheiro" },
  { value: "pix", label: "Pix" },
  { value: "cartao", label: "Cartão" },
  { value: "fiado", label: "Fiado" },
];
interface CartItem { product: ProductRow; quantity: number }
interface PayPart { method: Method; amount: string; received: string; customerId: string }

function CaixaPage() {
  const { companyId } = useActiveCompany();
  const qc = useQueryClient();
  const { data: products = [] } = useQuery(productsQueryOptions(companyId));
  const { data: fiado } = useQuery({ ...fiadoDataQueryOptions(companyId), enabled: Boolean(companyId) });
  const customers = (fiado?.customers ?? []).filter((c) => c.status === "active");

  const [mode, setMode] = useState<"quick" | "detailed">("quick");
  const [quickValue, setQuickValue] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [scan, setScan] = useState("");
  const [notes, setNotes] = useState("");
  const [parts, setParts] = useState<PayPart[]>([{ method: "dinheiro", amount: "", received: "", customerId: "" }]);
  const scanRef = useRef<HTMLInputElement>(null);

  const totalCents = mode === "quick"
    ? parseCurrencyInput(quickValue) ?? 0
    : cart.reduce((s, i) => s + i.product.sale_price_cents * i.quantity, 0);
  const costCents = mode === "quick" ? 0 : cart.reduce((s, i) => s + (i.product.cost_price_cents ?? 0) * i.quantity, 0);

  // A single payment part defaults to the full total
  const resolved = parts.map((p, idx) => ({
    ...p,
    cents: parts.length === 1 && idx === 0 && !p.amount ? totalCents : parseCurrencyInput(p.amount) ?? 0,
  }));
  const remaining = computeSplitPaymentBalance(totalCents, resolved.map((p) => ({ amountCents: p.cents })));

  const suggestions = useMemo(() => {
    const q = normalizeText(scan);
    if (!q) return [];
    return products.filter((p) => p.active && (normalizeText(p.name).includes(q) || p.barcode === scan.trim())).slice(0, 6);
  }, [products, scan]);

  function addProduct(p: ProductRow) {
    setCart((c) => {
      const found = c.find((i) => i.product.id === p.id);
      return found ? c.map((i) => (i.product.id === p.id ? { ...i, quantity: i.quantity + 1 } : i)) : [...c, { product: p, quantity: 1 }];
    });
    setScan("");
    scanRef.current?.focus();
  }

  function onScanEnter() {
    const code = scan.trim();
    const byCode = products.find((p) => p.active && p.barcode === code);
    const pick = byCode ?? (suggestions.length === 1 ? suggestions[0] : undefined);
    if (pick) addProduct(pick);
    else toast.error("Produto não encontrado");
  }

  const updatePart = (i: number, patch: Partial<PayPart>) => setParts((ps) => ps.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));

  const finish = useMutation({
    mutationFn: async () => {
      if (!companyId) throw new Error("Sem empresa");
      if (totalCents <= 0) throw new Error("Informe o valor da venda.");
      if (remaining !== 0) throw new Error(`Pagamentos não fecham o total (diferença ${formatCurrency(remaining)}).`);
      for (const p of resolved) {
        if (p.method === "fiado" && !p.customerId) throw new Error("Selecione o cliente do fiado.");
        if (p.method === "dinheiro" && p.received) {
          const r = parseCurrencyInput(p.received) ?? 0;
          if (r < p.cents) throw new Error("Valor recebido menor que o valor em dinheiro.");
        }
      }
      await createSale({
        companyId,
        mode,
        totalCents,
        costTotalCents: costCents,
        notes,
        items: mode === "quick" ? [] : cart.map((i) => ({
          productId: i.product.id,
          productName: i.product.name,
          quantity: i.quantity,
          unitPriceCents: i.product.sale_price_cents,
          costPriceCents: i.product.cost_price_cents ?? 0,
          subtotalCents: i.product.sale_price_cents * i.quantity,
        })),
        payments: resolved.filter((p) => p.cents > 0).map((p) => {
          const received = p.method === "dinheiro" && p.received ? parseCurrencyInput(p.received) : null;
          return {
            method: p.method,
            amountCents: p.cents,
            receivedCents: received,
            changeCents: received != null ? computeCashChange(p.cents, received) : null,
            customerId: p.method === "fiado" ? p.customerId : null,
          };
        }),
      });
    },
    onSuccess: () => {
      toast.success("Venda registrada");
      setQuickValue(""); setCart([]); setNotes("");
      setParts([{ method: "dinheiro", amount: "", received: "", customerId: "" }]);
      void qc.invalidateQueries({ queryKey: ["sales", companyId] });
      void qc.invalidateQueries({ queryKey: ["fiado-data"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao registrar"),
  });

  if (!companyId) return <NoCompany />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Caixa</h1>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-secondary p-1">
        {(["quick", "detailed"] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={`rounded-md py-2 text-sm font-medium ${mode === m ? "bg-card shadow-xs" : "text-muted-foreground"}`}>
            {m === "quick" ? "Rápido" : "Detalhado"}
          </button>
        ))}
      </div>

      {mode === "quick" ? (
        <div className="rounded-xl border border-border bg-card p-4">
          <Label>Valor da venda</Label>
          <Input autoFocus inputMode="decimal" className="mt-1 h-14 text-2xl font-bold" placeholder="0,00" value={quickValue} onChange={(e) => setQuickValue(e.target.value)} />
        </div>
      ) : (
        <div className="space-y-2 rounded-xl border border-border bg-card p-4">
          <div className="relative">
            <ScanBarcode className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input ref={scanRef} autoFocus className="pl-9" placeholder="Leia o código de barras ou busque o produto" value={scan}
              onChange={(e) => setScan(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onScanEnter(); } }} />
          </div>
          {suggestions.length > 0 && (
            <div className="divide-y divide-border rounded-lg border border-border">
              {suggestions.map((p) => (
                <button key={p.id} onClick={() => addProduct(p)} className="flex w-full justify-between p-2 text-left text-sm hover:bg-secondary">
                  <span className="truncate">{p.name}</span><span className="shrink-0 font-medium">{formatCurrency(p.sale_price_cents)}</span>
                </button>
              ))}
            </div>
          )}
          {cart.length === 0 && <p className="text-sm text-muted-foreground">Nenhum item adicionado.</p>}
          {cart.map((i) => (
            <div key={i.product.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-border pt-2">
              <div className="min-w-0"><p className="truncate text-sm font-medium">{i.product.name}</p><p className="text-xs text-muted-foreground">{formatCurrency(i.product.sale_price_cents)} × {i.quantity} = {formatCurrency(i.product.sale_price_cents * i.quantity)}</p></div>
              <div className="flex shrink-0 items-center gap-1">
                <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => setCart((c) => c.map((x) => x.product.id === i.product.id ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x))}><Minus className="h-3 w-3" /></Button>
                <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => setCart((c) => c.map((x) => x.product.id === i.product.id ? { ...x, quantity: x.quantity + 1 } : x))}><Plus className="h-3 w-3" /></Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setCart((c) => c.filter((x) => x.product.id !== i.product.id))}><Trash2 className="h-3 w-3" /></Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-baseline justify-between"><span className="text-sm text-muted-foreground">Total</span><span className="text-2xl font-bold">{formatCurrency(totalCents)}</span></div>
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Pagamento</h2>
          <Button size="sm" variant="outline" onClick={() => setParts((p) => [...p, { method: "pix", amount: "", received: "", customerId: "" }])}>Dividir</Button>
        </div>
        {resolved.map((p, i) => {
          const received = parseCurrencyInput(p.received);
          return (
            <div key={i} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex flex-wrap gap-1">
                {METHODS.map((m) => (
                  <button key={m.value} onClick={() => updatePart(i, { method: m.value })} className={`rounded-md border px-3 py-1.5 text-sm ${p.method === m.value ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{m.label}</button>
                ))}
                {parts.length > 1 && <Button size="sm" variant="ghost" onClick={() => setParts((ps) => ps.filter((_, idx) => idx !== i))}><Trash2 className="h-3 w-3" /></Button>}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><Label className="text-xs">Valor</Label><Input inputMode="decimal" placeholder={parts.length === 1 ? formatCurrency(totalCents) : "0,00"} value={p.amount} onChange={(e) => updatePart(i, { amount: e.target.value })} /></div>
                {p.method === "dinheiro" && <div><Label className="text-xs">Recebido</Label><Input inputMode="decimal" placeholder="0,00" value={p.received} onChange={(e) => updatePart(i, { received: e.target.value })} /></div>}
                {p.method === "fiado" && (
                  <div><Label className="text-xs">Cliente</Label>
                    <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={p.customerId} onChange={(e) => updatePart(i, { customerId: e.target.value })}>
                      <option value="">Selecione…</option>
                      {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                )}
              </div>
              {p.method === "dinheiro" && received != null && received >= p.cents && <p className="text-sm font-medium text-primary">Troco: {formatCurrency(computeCashChange(p.cents, received))}</p>}
            </div>
          );
        })}
        {parts.length > 1 && <p className={`text-sm font-medium ${remaining === 0 ? "text-primary" : "text-destructive"}`}>{remaining === 0 ? "Pagamentos conferem com o total" : `Falta distribuir: ${formatCurrency(remaining)}`}</p>}
        <Input placeholder="Observação (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Button className="h-12 w-full text-base" disabled={finish.isPending} onClick={() => finish.mutate()}>Finalizar venda</Button>
      </div>
    </div>
  );
}
