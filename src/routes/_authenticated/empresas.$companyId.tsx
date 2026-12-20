import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ClipboardCheck, KeyRound, LogIn, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pageHead } from "@/components/PageHead";
import { useActiveCompany } from "@/hooks/use-active-company";
import { setStoredCompanyId, setViewingAsCompany } from "@/lib/fiado-queries";
import { formatCurrency, formatDateBR, formatDateTimeBR } from "@/lib/format";
import { manageOwnerAccount } from "@/lib/manage-owner-account.functions";
import {
  companyCheckQueryOptions,
  masterCompaniesQueryOptions,
  toggleCompanyStatus,
  updateCompanyDetails,
  type CompanyCheck,
  type CompanyRow,
} from "@/lib/platform-queries";

export const Route = createFileRoute("/_authenticated/empresas/$companyId")({
  head: pageHead("Empresa", "Dados, dono e checagem de uma empresa da plataforma."),
  component: EmpresaDetailPage,
});

function errorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : (e as { message?: string } | null)?.message;
  return msg || "Erro";
}

function EmpresaDetailPage() {
  const { companyId } = Route.useParams();
  const { access } = useActiveCompany();
  const { data: companies = [], isPending } = useQuery({
    ...masterCompaniesQueryOptions(),
    enabled: Boolean(access?.isMaster),
  });

  if (!access?.isMaster) {
    return <p className="text-sm text-muted-foreground">Acesso restrito ao administrador master.</p>;
  }
  if (isPending) return <p className="text-sm text-muted-foreground">Carregando empresa...</p>;

  const company = companies.find((c) => c.id === companyId);
  if (!company) {
    return (
      <div className="space-y-3">
        <BackToEmpresas />
        <p className="text-sm text-muted-foreground">Empresa não encontrada. Ela pode ter sido excluída.</p>
      </div>
    );
  }

  return <CompanyDetail key={company.id} company={company} />;
}

function BackToEmpresas() {
  return (
    <Link to="/empresas" className="inline-flex items-center gap-1 text-sm font-medium text-primary">
      <ArrowLeft className="h-4 w-4" />
      Empresas
    </Link>
  );
}

function CompanyDetail({ company }: { company: CompanyRow }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: company.name,
    segment: company.segment,
    phone: company.phone ?? "",
    address: company.address ?? "",
  });

  const check = useQuery({ ...companyCheckQueryOptions(company.id), enabled: false });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["master-companies"] });
    void qc.invalidateQueries({ queryKey: ["user-access"] });
  };

  const save = useMutation({
    mutationFn: () => {
      if (!form.name.trim()) throw new Error("Informe o nome da empresa.");
      return updateCompanyDetails(company.id, form);
    },
    onSuccess: () => {
      toast.success("Dados da empresa salvos");
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const toggle = useMutation({
    mutationFn: () => toggleCompanyStatus(company.id, company.status),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  });

  function openAsCompany() {
    setStoredCompanyId(company.id);
    setViewingAsCompany(true);
    void qc.invalidateQueries();
    void navigate({ to: "/inicio" });
  }

  const active = company.status === "active";

  return (
    <div className="space-y-4">
      <BackToEmpresas />

      <div>
        <h1 className="text-xl font-bold">{company.name}</h1>
        <p className="text-sm text-muted-foreground">
          {company.segment} · {active ? "Ativa" : "Inativa"} · cadastrada em {formatDateBR(company.created_at)}
        </p>
      </div>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">Checagem</h2>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Aperta o botão e o sistema confere como essa empresa está: se tem dono, produtos, vendas, fiado e quando foi
          a última movimentação.
        </p>
        <Button
          className="w-full"
          disabled={check.isFetching}
          onClick={() => {
            void check.refetch().then((result) => {
              if (result.error) toast.error(errorMessage(result.error));
            });
          }}
        >
          {check.isFetching ? "Checando..." : check.data ? "Checar de novo" : "Fazer checagem"}
        </Button>
        {check.data && <CheckReport company={company} check={check.data} />}
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Dados da empresa</h2>
        <div className="space-y-2.5">
          <div className="space-y-1">
            <Label htmlFor="emp-name" className="text-xs">Nome</Label>
            <Input id="emp-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="emp-segment" className="text-xs">Segmento</Label>
            <Input
              id="emp-segment"
              value={form.segment}
              onChange={(e) => setForm({ ...form, segment: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="emp-phone" className="text-xs">Telefone</Label>
            <Input
              id="emp-phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="emp-address" className="text-xs">Endereço</Label>
            <Input
              id="emp-address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>
        </div>
        <Button className="w-full" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Salvando..." : "Salvar dados"}
        </Button>
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Dono</h2>
        {company.owners.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum dono vinculado ainda. O login do dono é criado na lista de empresas.
          </p>
        ) : (
          company.owners.map((o) => (
            <OwnerAccountActions key={o.id} owner={o} onChanged={refresh} />
          ))
        )}
      </section>

      <div className="flex flex-col gap-2.5">
        {active && (
          <Button variant="outline" className="w-full gap-1.5" onClick={openAsCompany}>
            <LogIn className="h-4 w-4" />
            Abrir como empresa
          </Button>
        )}
        <Button variant="outline" className="w-full" disabled={toggle.isPending} onClick={() => toggle.mutate()}>
          {active ? "Desativar empresa" : "Ativar empresa"}
        </Button>
      </div>
    </div>
  );
}

function CheckReport({ company, check }: { company: CompanyRow; check: CompanyCheck }) {
  const active = company.status === "active";
  const daysSinceMovement = check.lastMovementAt
    ? Math.floor((Date.now() - new Date(check.lastMovementAt).getTime()) / 86_400_000)
    : null;

  const verdict = !active
    ? "Empresa inativa."
    : daysSinceMovement === null
      ? "Empresa ativa, mas ainda sem uso registrado."
      : daysSinceMovement > 7
        ? `Sem movimentação há ${daysSinceMovement} dias. Vale conferir com o dono.`
        : "Empresa ativa e usando o sistema.";

  const lines: { label: string; value: string }[] = [
    { label: "Situação", value: active ? "Ativa" : "Inativa" },
    {
      label: "Dono",
      value:
        company.owners.length > 0
          ? company.owners.map((o) => o.email ?? o.display_name).join(", ")
          : "Nenhum vinculado",
    },
    { label: "Produtos cadastrados", value: String(check.productsCount) },
    { label: "Clientes cadastrados", value: String(check.customersCount) },
    {
      label: "Fiado em aberto",
      value:
        check.debtorsCount > 0
          ? `${formatCurrency(check.openDebtCents)} (${check.debtorsCount} ${check.debtorsCount === 1 ? "cliente devendo" : "clientes devendo"})`
          : "Nada em aberto",
    },
    {
      label: "Vendas",
      value: `${check.salesCount} no total · ${formatCurrency(check.salesTotalCents)}`,
    },
    { label: "Vendas hoje", value: formatCurrency(check.salesTodayCents) },
    { label: "Vendas este mês", value: formatCurrency(check.salesMonthCents) },
    {
      label: "Última movimentação",
      value: check.lastMovementAt ? formatDateTimeBR(check.lastMovementAt) : "Nenhuma ainda",
    },
  ];

  return (
    <div className="space-y-2.5 rounded-lg border border-border bg-background p-3">
      <p className="text-sm font-semibold">{verdict}</p>
      <dl className="space-y-1.5">
        {lines.map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-3 text-sm">
            <dt className="shrink-0 text-muted-foreground">{line.label}</dt>
            <dd className="min-w-0 truncate text-right font-medium">{line.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Conta do dono: redefinir a senha e trocar o e-mail dele.
 * É o poder do master pra resolver quando o dono esquece a senha ou
 * troca de e-mail — ele pede, o master resolve aqui e passa o acesso novo.
 */
function OwnerAccountActions({
  owner,
  onChanged,
}: {
  owner: CompanyRow["owners"][number];
  onChanged: () => void;
}) {
  const manageAccount = useServerFn(manageOwnerAccount);
  const [openForm, setOpenForm] = useState<"password" | "email" | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("A senha nova precisa ter pelo menos 6 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("As senhas não conferem.");
      return;
    }
    setSaving(true);
    try {
      await manageAccount({ data: { action: "reset-password", userId: owner.user_id, newPassword } });
      toast.success("Senha do dono redefinida. Passa a senha nova pra ele.");
      setNewPassword("");
      setConfirmPassword("");
      setOpenForm(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleChangeEmail(e: React.FormEvent) {
    e.preventDefault();
    const email = newEmail.trim().toLowerCase();
    if (!email.includes("@")) {
      toast.error("Informe um e-mail válido.");
      return;
    }
    setSaving(true);
    try {
      await manageAccount({ data: { action: "change-email", userId: owner.user_id, newEmail: email } });
      toast.success("E-mail do dono trocado. Ele entra com o e-mail novo e a mesma senha.");
      setNewEmail("");
      setOpenForm(null);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2.5">
      <p className="text-sm">
        {owner.display_name} <span className="text-muted-foreground">{owner.email}</span>
      </p>

      {openForm === null && (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="flex-1 gap-1.5" onClick={() => setOpenForm("password")}>
            <KeyRound className="h-4 w-4" />
            Redefinir senha
          </Button>
          <Button size="sm" variant="outline" className="flex-1 gap-1.5" onClick={() => setOpenForm("email")}>
            <Mail className="h-4 w-4" />
            Trocar e-mail
          </Button>
        </div>
      )}

      {openForm === "password" && (
        <form onSubmit={handleResetPassword} className="flex flex-col gap-2.5">
          <div className="space-y-1">
            <Label htmlFor={`owner-new-password-${owner.id}`} className="text-xs">
              Nova senha do dono (mín. 6 caracteres)
            </Label>
            <Input
              id={`owner-new-password-${owner.id}`}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`owner-confirm-password-${owner.id}`} className="text-xs">
              Confirmar nova senha
            </Label>
            <Input
              id={`owner-confirm-password-${owner.id}`}
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={saving}>
            {saving ? "Redefinindo..." : "Salvar nova senha"}
          </Button>
          <button
            type="button"
            className="self-center text-xs font-medium text-muted-foreground"
            onClick={() => setOpenForm(null)}
          >
            Cancelar
          </button>
        </form>
      )}

      {openForm === "email" && (
        <form onSubmit={handleChangeEmail} className="flex flex-col gap-2.5">
          <div className="space-y-1">
            <Label htmlFor={`owner-new-email-${owner.id}`} className="text-xs">
              Novo e-mail do dono
            </Label>
            <Input
              id={`owner-new-email-${owner.id}`}
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={saving}>
            {saving ? "Trocando..." : "Trocar e-mail"}
          </Button>
          <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
            A troca vale na hora, sem link de confirmação. O dono entra com o e-mail novo e a mesma senha.
          </p>
          <button
            type="button"
            className="self-center text-xs font-medium text-muted-foreground"
            onClick={() => setOpenForm(null)}
          >
            Cancelar
          </button>
        </form>
      )}
    </div>
  );
}
