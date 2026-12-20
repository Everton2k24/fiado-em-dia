import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { productsQueryOptions, upsertProduct, type ProductRow } from "@/lib/platform-queries";
import { requireCompanyView } from "@/lib/fiado-queries";
import { formatCurrency, normalizeText, parseCurrencyInput } from "@/lib/format";
import { useActiveCompany } from "@/hooks/use-active-company";
import { NoCompany } from "@/components/NoCompany";
import { pageHead } from "@/components/PageHead";

export const Route = createFileRoute("/_authenticated/produtos")({
  head: pageHead("Produtos", "Cadastro de produtos, preços e códigos de barras."),
  beforeLoad: ({ context }) => requireCompanyView(context),
  component: ProdutosPage,
});

const centsToInput = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));

function ProdutosPage() {
  const { companyId } = useActiveCompany();
  const qc = useQueryClient();
  const { data: products = [] } = useQuery(productsQueryOptions(companyId));
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Partial<ProductRow> | null>(null);
  const [form, setForm] = useState({ name: "", barcode: "", unit: "un", category: "Geral", sale: "", cost: "", active: true });

  const list = useMemo(() => {
    const q = normalizeText(search);
    return products.filter((p) => !q || normalizeText(p.name).includes(q) || (p.barcode ?? "").includes(search.trim()));
  }, [products, search]);

  const save = useMutation({
    mutationFn: async () => {
      if (!companyId) throw new Error("Sem empresa");
      const sale = parseCurrencyInput(form.sale);
      if (!form.name.trim() || sale == null) throw new Error("Informe nome e preço de venda.");
      await upsertProduct({
        ...(editing?.id ? { id: editing.id } : {}),
        companyId,
        name: form.name,
        barcode: form.barcode,
        unit: form.unit,
        category: form.category,
        salePriceCents: sale,
        costPriceCents: parseCurrencyInput(form.cost),
        active: form.active,
      });
    },
    onSuccess: () => {
      toast.success("Produto salvo");
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ["products", companyId] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao salvar"),
  });

  function open(p?: ProductRow) {
    setEditing(p ?? {});
    setForm({
      name: p?.name ?? "",
      barcode: p?.barcode ?? "",
      unit: p?.unit ?? "un",
      category: p?.category ?? "Geral",
      sale: centsToInput(p?.sale_price_cents ?? null),
      cost: centsToInput(p?.cost_price_cents ?? null),
      active: p?.active ?? true,
    });
  }

  if (!companyId) return <NoCompany />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Produtos</h1>
        <Button onClick={() => open()} className="gap-1.5"><Plus className="h-4 w-4" />Novo</Button>
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar por nome ou código de barras" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {list.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhum produto cadastrado.</p>}
        {list.map((p) => (
          <button key={p.id} onClick={() => open(p)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 p-3 text-left hover:bg-secondary">
            <div className="min-w-0">
              <p className="truncate font-medium">{p.name} {!p.active && <span className="text-xs text-muted-foreground">(inativo)</span>}</p>
              <p className="truncate text-xs text-muted-foreground">{p.category} · {p.unit}{p.barcode ? ` · ${p.barcode}` : ""}</p>
            </div>
            <div className="text-right">
              <p className="font-semibold">{formatCurrency(p.sale_price_cents)}</p>
              {p.cost_price_cents != null && <p className="text-xs text-muted-foreground">custo {formatCurrency(p.cost_price_cents)}</p>}
            </div>
          </button>
        ))}
      </div>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing?.id ? "Editar produto" : "Novo produto"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div><Label>Nome</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label>Código de barras</Label><Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} placeholder="Use o leitor ou digite" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label>Categoria</Label><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
              <div><Label>Unidade</Label><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div>
              <div><Label>Preço de venda</Label><Input inputMode="decimal" value={form.sale} onChange={(e) => setForm({ ...form, sale: e.target.value })} placeholder="0,00" /></div>
              <div><Label>Preço de custo</Label><Input inputMode="decimal" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} placeholder="0,00" /></div>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />Produto ativo</label>
            <Button disabled={save.isPending} onClick={() => save.mutate()}>Salvar</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
