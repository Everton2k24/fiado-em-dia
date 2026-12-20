import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, FlaskConical, LogIn, Search, Settings2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeText } from "@/lib/format";
import {
  assignCompanyOwnerByEmail,
  createCompany,
  createCompanyOwnerLogin,
  createDemoCompany,
  deleteCompany,
  masterCompaniesQueryOptions,
  removeCompanyOwner,
  toggleCompanyStatus,
} from "@/lib/platform-queries";
import { setStoredCompanyId, setViewingAsCompany } from "@/lib/fiado-queries";
import { useActiveCompany } from "@/hooks/use-active-company";

/**
 * Administração de comércios (só o master vê).
 * Vive na aba Empresas. Não vai para Configurações: lá ficam só as coisas
 * da conta do master, para as abas não repetirem a mesma coisa.
 */
export function CompanyAdmin() {
  const { access } = useActiveCompany();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: companies = [] } = useQuery({ ...masterCompaniesQueryOptions(), enabled: Boolean(access?.isMaster) });
  const [form, setForm] = useState({ name: "", segment: "", phone: "", address: "" });
  const [search, setSearch] = useState("");
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [ownerForms, setOwnerForms] = useState<Record<string, { name: string; email: string; password: string }>>({});
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["master-companies"] });
    void qc.invalidateQueries({ queryKey: ["user-access"] });
  };
  const onError = (e: unknown) => {
    // Erros do Supabase não são instâncias de Error — sem isso o aviso
    // mostra só "Erro" e esconde o motivo de verdade.
    const msg = e instanceof Error ? e.message : (e as { message?: string } | null)?.message;
    toast.error(msg || "Erro");
  };

  const create = useMutation({
    mutationFn: () => {
      if (!form.name.trim()) throw new Error("Informe o nome.");
      return createCompany(form);
    },
    onSuccess: () => {
      toast.success("Empresa cadastrada");
      setForm({ name: "", segment: "", phone: "", address: "" });
      refresh();
    },
    onError,
  });
  const createDemo = useMutation({
    mutationFn: () => createDemoCompany(),
    onSuccess: () => {
      toast.success("Empresa de teste criada");
      refresh();
    },
    onError,
  });
  /** Entra na interface da empresa para testar ou ver o que o dono vê. Permanente: serve para testar antes de entregar e para conferir qualquer problema depois da venda. */
  function openAsCompany(id: string) {
    setStoredCompanyId(id);
    setViewingAsCompany(true);
    void qc.invalidateQueries();
    void navigate({ to: "/inicio" });
  }
  const toggle = useMutation({
    mutationFn: (c: { id: string; status: string }) => toggleCompanyStatus(c.id, c.status),
    onSuccess: refresh,
    onError,
  });
  const assign = useMutation({
    mutationFn: (id: string) => assignCompanyOwnerByEmail(id, emails[id] ?? ""),
    onSuccess: (_, id) => {
      toast.success("Proprietário vinculado");
      setEmails({ ...emails, [id]: "" });
      refresh();
    },
    onError,
  });
  const remove = useMutation({ mutationFn: removeCompanyOwner, onSuccess: refresh, onError });
  const createLogin = useMutation({
    mutationFn: (id: string) => {
      const f = ownerForms[id] ?? { name: "", email: "", password: "" };
      return createCompanyOwnerLogin(id, f);
    },
    onSuccess: (_, id) => {
      toast.success("Login do dono criado e acesso liberado");
      setOwnerForms({ ...ownerForms, [id]: { name: "", email: "", password: "" } });
      refresh();
    },
    onError,
  });
  const removeCompany = useMutation({
    mutationFn: (id: string) => deleteCompany(id),
    onSuccess: () => {
      toast.success("Empresa excluída");
      refresh();
    },
    onError,
  });

  if (!access?.isMaster) return <p className="text-sm text-muted-foreground">Acesso restrito ao administrador master.</p>;

  const visibleCompanies = companies.filter((c) => {
    const term = normalizeText(search.trim());
    if (!term) return true;
    return normalizeText(c.name).includes(term) || normalizeText(c.segment).includes(term);
  });

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">Empresa de teste</h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Cria um mercadinho de exemplo com 12 produtos e 2 clientes (um com dívida inicial) para testar o sistema
          inteiro sem cadastrar nada na mão. Depois é só excluir como qualquer empresa.
        </p>
        <Button
          variant="outline"
          className="w-full gap-1.5"
          disabled={createDemo.isPending}
          onClick={() => createDemo.mutate()}
        >
          <FlaskConical className="h-4 w-4" />
          Criar empresa de teste
        </Button>
      </div>

      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">Nova empresa</h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Cadastre o comércio, crie o login do dono e libere o acesso. O dono só entra na conta dele depois que a
          empresa está ativa e o login está vinculado aqui.
        </p>
        <Input
          placeholder="Nome do estabelecimento"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <div className="grid grid-cols-2 gap-2">
          <Input
            placeholder="Segmento (ex.: Mercadinho)"
            value={form.segment}
            onChange={(e) => setForm({ ...form, segment: e.target.value })}
          />
          <Input
            placeholder="Telefone"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>
        <Input
          placeholder="Endereço"
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
        />
        <Button className="w-full" disabled={create.isPending} onClick={() => create.mutate()}>
          Cadastrar empresa
        </Button>
      </div>

      {companies.length > 0 && (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar empresa pelo nome"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}

      {visibleCompanies.map((c) => {
        const ownerForm = ownerForms[c.id] ?? { name: "", email: "", password: "" };
        const setOwnerForm = (patch: Partial<typeof ownerForm>) =>
          setOwnerForms({ ...ownerForms, [c.id]: { ...ownerForm, ...patch } });
        return (
          <div key={c.id} className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="text-xs text-muted-foreground">
                  {c.segment} · {c.status === "active" ? "Ativa" : "Inativa"}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => toggle.mutate(c)}>
                {c.status === "active" ? "Desativar" : "Ativar"}
              </Button>
            </div>

            <div className="flex gap-2">
              {c.status === "active" && (
                <Button size="sm" variant="outline" className="flex-1 gap-1.5" onClick={() => openAsCompany(c.id)}>
                  <LogIn className="h-4 w-4" />
                  Abrir como empresa
                </Button>
              )}
              <Button size="sm" variant="outline" className="flex-1 gap-1.5" asChild>
                <Link to="/empresas/$companyId" params={{ companyId: c.id }}>
                  <Settings2 className="h-4 w-4" />
                  Gerenciar
                </Link>
              </Button>
            </div>

            {c.owners.map((o) => (
              <div key={o.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate">
                  {o.display_name} <span className="text-muted-foreground">{o.email}</span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => remove.mutate(o.id)}>
                  Remover
                </Button>
              </div>
            ))}

            <div className="space-y-2 rounded-lg border border-border bg-background p-3">
              <p className="text-xs font-semibold">Criar login do dono</p>
              <Input
                placeholder="Nome do dono"
                value={ownerForm.name}
                onChange={(e) => setOwnerForm({ name: e.target.value })}
              />
              <Input
                placeholder="E-mail do dono"
                type="email"
                value={ownerForm.email}
                onChange={(e) => setOwnerForm({ email: e.target.value })}
              />
              <Input
                placeholder="Senha (mín. 6 caracteres)"
                type="password"
                value={ownerForm.password}
                onChange={(e) => setOwnerForm({ password: e.target.value })}
              />
              <Button
                className="w-full"
                disabled={createLogin.isPending}
                onClick={() => createLogin.mutate(c.id)}
              >
                Criar login e liberar acesso
              </Button>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                O dono entra com esse e-mail e senha e cai direto na conta do comércio dele. Se o e-mail pedir
                confirmação, ele confirma pelo link que chega no e-mail dele.
              </p>
            </div>

            <div className="flex gap-2">
              <Input
                placeholder="E-mail de uma conta já criada"
                value={emails[c.id] ?? ""}
                onChange={(e) => setEmails({ ...emails, [c.id]: e.target.value })}
              />
              <Button variant="outline" onClick={() => assign.mutate(c.id)} disabled={assign.isPending}>
                Vincular
              </Button>
            </div>

            <Button
              size="sm"
              variant="ghost"
              className="gap-1.5 text-destructive"
              disabled={removeCompany.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `Excluir ${c.name} para sempre, com todos os clientes, vendas e fiado dela? Essa ação não tem volta.`,
                  )
                ) {
                  removeCompany.mutate(c.id);
                }
              }}
            >
              <Trash2 className="h-4 w-4" />
              Excluir empresa
            </Button>
          </div>
        );
      })}
      {companies.length === 0 && (
        <p className="text-xs text-muted-foreground">Nenhuma empresa cadastrada ainda.</p>
      )}
      {companies.length > 0 && visibleCompanies.length === 0 && (
        <p className="text-xs text-muted-foreground">Nenhuma empresa com esse nome.</p>
      )}
    </div>
  );
}
