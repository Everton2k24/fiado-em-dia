import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { assignCompanyOwnerByEmail, createCompany, masterCompaniesQueryOptions, removeCompanyOwner, toggleCompanyStatus } from "@/lib/platform-queries";
import { useActiveCompany } from "@/hooks/use-active-company";
import { pageHead } from "@/components/PageHead";

export const Route = createFileRoute("/_authenticated/master")({
  head: pageHead("Painel Master", "Gestão das empresas e proprietários da plataforma."),
  component: MasterPage,
});

function MasterPage() {
  const { access } = useActiveCompany();
  const qc = useQueryClient();
  const { data: companies = [] } = useQuery({ ...masterCompaniesQueryOptions(), enabled: Boolean(access?.isMaster) });
  const [form, setForm] = useState({ name: "", segment: "", phone: "", address: "" });
  const [emails, setEmails] = useState<Record<string, string>>({});
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["master-companies"] }); void qc.invalidateQueries({ queryKey: ["user-access"] }); };
  const onError = (e: unknown) => toast.error(e instanceof Error ? e.message : "Erro");

  const create = useMutation({
    mutationFn: () => { if (!form.name.trim()) throw new Error("Informe o nome."); return createCompany(form); },
    onSuccess: () => { toast.success("Empresa cadastrada"); setForm({ name: "", segment: "", phone: "", address: "" }); refresh(); }, onError,
  });
  const toggle = useMutation({ mutationFn: (c: { id: string; status: string }) => toggleCompanyStatus(c.id, c.status), onSuccess: refresh, onError });
  const assign = useMutation({
    mutationFn: (id: string) => assignCompanyOwnerByEmail(id, emails[id] ?? ""),
    onSuccess: (_, id) => { toast.success("Proprietário vinculado"); setEmails({ ...emails, [id]: "" }); refresh(); }, onError,
  });
  const remove = useMutation({ mutationFn: removeCompanyOwner, onSuccess: refresh, onError });

  if (!access?.isMaster) return <p className="text-sm text-muted-foreground">Acesso restrito ao administrador master.</p>;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Painel Master</h1>
      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Nova empresa</h2>
        <Input placeholder="Nome do estabelecimento" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="Segmento (ex.: Mercadinho)" value={form.segment} onChange={(e) => setForm({ ...form, segment: e.target.value })} />
          <Input placeholder="Telefone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
        <Input placeholder="Endereço" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        <Button className="w-full" disabled={create.isPending} onClick={() => create.mutate()}>Cadastrar empresa</Button>
      </div>
      {companies.map((c) => (
        <div key={c.id} className="space-y-2 rounded-xl border border-border bg-card p-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <div className="min-w-0"><p className="truncate font-semibold">{c.name}</p><p className="text-xs text-muted-foreground">{c.segment} · {c.status === "active" ? "Ativa" : "Inativa"}</p></div>
            <Button size="sm" variant="outline" onClick={() => toggle.mutate(c)}>{c.status === "active" ? "Desativar" : "Ativar"}</Button>
          </div>
          {c.owners.map((o) => (
            <div key={o.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 truncate">{o.display_name} <span className="text-muted-foreground">{o.email}</span></span>
              <Button size="sm" variant="ghost" onClick={() => remove.mutate(o.id)}>Remover</Button>
            </div>
          ))}
          <div className="flex gap-2">
            <Input placeholder="E-mail do proprietário" value={emails[c.id] ?? ""} onChange={(e) => setEmails({ ...emails, [c.id]: e.target.value })} />
            <Button onClick={() => assign.mutate(c.id)} disabled={assign.isPending}>Vincular</Button>
          </div>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">O proprietário precisa criar a conta no app antes de ser vinculado.</p>
    </div>
  );
}
