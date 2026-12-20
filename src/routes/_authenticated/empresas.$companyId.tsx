import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ArrowLeft, CheckCircle2, ClipboardCheck, Info, KeyRound, LogIn, Mail } from "lucide-react";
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
  companyDiagnosisQueryOptions,
  masterCompaniesQueryOptions,
  toggleCompanyStatus,
  updateCompanyDetails,
  type CompanyDiagnosis,
  type CompanyRow,
  type DiagnosisFinding,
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

  const manageAccount = useServerFn(manageOwnerAccount);
  const diagnosis = useQuery({
    ...companyDiagnosisQueryOptions({ id: company.id, status: company.status, ownersCount: company.owners.length }),
    enabled: false,
  });
  const [accountFindings, setAccountFindings] = useState<DiagnosisFinding[] | null>(null);
  const [checking, setChecking] = useState(false);

  async function handleCheck() {
    setChecking(true);
    try {
      const [, findings] = await Promise.all([
        diagnosis.refetch().then((result) => {
          if (result.error) throw result.error;
        }),
        checkOwnerAccounts(),
      ]);
      setAccountFindings(findings);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setChecking(false);
    }
  }

  /** Confere a conta de cada dono: e-mail confirmado e se já entrou alguma vez. */
  async function checkOwnerAccounts(): Promise<DiagnosisFinding[]> {
    const findings: DiagnosisFinding[] = [];
    for (const owner of company.owners) {
      try {
        const result = await manageAccount({ data: { action: "account-status", userId: owner.user_id } });
        if (result.action !== "account-status") continue;
        if (!result.emailConfirmedAt) {
          findings.push({
            severity: "problem",
            title: "E-mail do dono não confirmado",
            detail: `A conta de ${owner.display_name} (${result.email ?? owner.email ?? "sem e-mail"}) ainda não confirmou o e-mail, então ele pode não conseguir entrar no sistema.`,
            action: "Troca o e-mail dele aqui embaixo, pode ser o mesmo e-mail, que confirma na hora.",
          });
        }
        if (!result.lastSignInAt) {
          findings.push({
            severity: "warning",
            title: "Dono nunca entrou",
            detail: `A conta de ${owner.display_name} foi criada, mas ele nunca fez login. Pode ter travado na senha ou nem tentou ainda.`,
            action: "Chama o dono pra saber; se for a senha, redefine aqui embaixo e passa pra ele.",
          });
        } else {
          findings.push({
            severity: "info",
            title: "Último login do dono",
            detail: `${owner.display_name} entrou pela última vez em ${formatDateTimeBR(result.lastSignInAt)}.`,
          });
        }
      } catch (err) {
        findings.push({
          severity: "warning",
          title: "Não consegui conferir a conta do dono",
          detail: errorMessage(err),
        });
      }
    }
    return findings;
  }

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
          Aperta o botão e o sistema faz uma varredura nessa empresa: procura o que pode estar quebrando o uso, diz a
          causa e o que fazer pra resolver.
        </p>
        <Button className="w-full" disabled={checking} onClick={() => void handleCheck()}>
          {checking ? "Checando..." : diagnosis.data ? "Checar de novo" : "Fazer checagem"}
        </Button>
        {diagnosis.data && (
          <DiagnosisReport company={company} diagnosis={diagnosis.data} accountFindings={accountFindings ?? []} />
        )}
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

const SEVERITY_ORDER: Record<DiagnosisFinding["severity"], number> = { problem: 0, warning: 1, info: 2 };

function FindingIcon({ severity }: { severity: DiagnosisFinding["severity"] }) {
  if (severity === "problem") return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />;
  if (severity === "warning") return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />;
  return <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />;
}

function DiagnosisReport({
  company,
  diagnosis,
  accountFindings,
}: {
  company: CompanyRow;
  diagnosis: CompanyDiagnosis;
  accountFindings: DiagnosisFinding[];
}) {
  const check = diagnosis.summary;
  const findings = [...accountFindings, ...diagnosis.findings].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
  );
  const problems = findings.filter((f) => f.severity === "problem").length;
  const warnings = findings.filter((f) => f.severity === "warning").length;

  const verdict =
    problems > 0
      ? `Encontrei ${problems} ${problems === 1 ? "problema" : "problemas"} nessa empresa.`
      : warnings > 0
        ? `Funcionando, mas com ${warnings} ${warnings === 1 ? "ponto" : "pontos"} de atenção.`
        : "Nenhum problema encontrado. Tá tudo funcionando.";

  const lines: { label: string; value: string }[] = [
    { label: "Situação", value: company.status === "active" ? "Ativa" : "Inativa" },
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
    <div className="space-y-3 rounded-lg border border-border bg-background p-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        {problems > 0 ? (
          <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
        ) : warnings > 0 ? (
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
        )}
        {verdict}
      </p>

      <ul className="space-y-2.5">
        {findings.map((finding, i) => (
          <li key={`${finding.title}-${i}`} className="flex gap-2">
            <FindingIcon severity={finding.severity} />
            <div className="min-w-0">
              <p className="text-sm font-medium">{finding.title}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{finding.detail}</p>
              {finding.action && <p className="text-xs leading-relaxed font-medium">O que fazer: {finding.action}</p>}
            </div>
          </li>
        ))}
      </ul>

      <dl className="space-y-1.5 border-t border-border pt-2.5">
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
