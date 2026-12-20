import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Home, Users, Wallet, Settings, ShoppingCart, Package, Receipt, Landmark, ShieldCheck, Building2, ArrowLeft } from "lucide-react";
import { isViewingAsCompany, setStoredCompanyId, setViewingAsCompany } from "@/lib/fiado-queries";
import { useQueryClient } from "@tanstack/react-query";
import type { UserAccess } from "@/lib/fiado-queries";

/** Interface da empresa: o que o dono e a equipe veem no dia a dia. */
const COMPANY_NAV = [
  { to: "/inicio", label: "Início", icon: Home },
  { to: "/caixa", label: "Caixa", icon: ShoppingCart },
  { to: "/vendas", label: "Vendas", icon: Receipt },
  { to: "/produtos", label: "Produtos", icon: Package },
  { to: "/fiado", label: "Fiado", icon: Wallet },
  { to: "/clientes", label: "Clientes", icon: Users },
  { to: "/financeiro", label: "Financeiro", icon: Landmark },
  { to: "/configuracoes", label: "Config.", icon: Settings },
] as const;

/** Interface do master: painel, empresas e configurações. Sem caixa, sem fiado. */
const MASTER_NAV = [
  { to: "/master", label: "Painel", icon: ShieldCheck },
  { to: "/empresas", label: "Empresas", icon: Building2 },
  { to: "/configuracoes", label: "Config.", icon: Settings },
] as const;

const MOBILE_COMPANY_NAV = ["/inicio", "/caixa", "/vendas", "/fiado", "/master", "/configuracoes"];

interface AppShellProps {
  access: UserAccess;
  children: ReactNode;
}

export function AppShell({ access, children }: AppShellProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const queryClient = useQueryClient();
  // Dois modos de verdade: o master fica no painel dele; a interface da
  // empresa só aparece quando ele entra como empresa (ou para quem é da empresa).
  const asCompany = !access.isMaster || isViewingAsCompany();
  const masterMode = access.isMaster && !asCompany;
  const nav = masterMode
    ? MASTER_NAV
    : [...COMPANY_NAV, ...(access.isMaster ? [{ to: "/master", label: "Master", icon: ShieldCheck } as const] : [])];
  const mobileNav = masterMode ? MASTER_NAV : nav.filter((n) => MOBILE_COMPANY_NAV.includes(n.to));

  return (
    <div className="min-h-screen bg-background text-foreground pb-20 md:pb-8">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 justify-between px-4">
          <Link to={access.isMaster ? "/master" : "/inicio"} className="flex items-center gap-2.5">
            <img src="/logo-meucaixa.webp" alt="MeuCaixa" className="h-8 w-8 rounded-lg" />
            <div className="min-w-0 leading-tight">
              <span className="block font-semibold tracking-tight text-foreground">MeuCaixa</span>
              <span className="block max-w-[140px] truncate text-[11px] text-muted-foreground">
                {masterMode ? "Painel Master" : (access.activeCompany?.name ?? "Nenhuma empresa")}
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-0.5 overflow-x-auto md:flex" aria-label="Navegação principal">
            {nav.map(({ to, label, icon: Icon }) => {
              const active = pathname === to || pathname.startsWith(`${to}/`);
              return (
                <Link
                  key={to}
                  to={to}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Link>
              );
            })}
          </nav>

          {asCompany && access.companies.length > 1 && (
            <select
              aria-label="Empresa ativa"
              className="max-w-[140px] rounded-md border border-border bg-card px-2 py-1 text-xs"
              value={access.activeCompanyId ?? ""}
              onChange={(e) => {
                setStoredCompanyId(e.target.value);
                if (access.isMaster) setViewingAsCompany(true);
                void queryClient.invalidateQueries();
              }}
            >
              {access.companies.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
          <Link
            to="/configuracoes"
            className="flex items-center gap-2 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
          >
            <span className="max-w-[110px] truncate">{access.displayName}</span>
          </Link>
        </div>

        {access.isMaster && asCompany && (
          <div className="border-t border-border bg-secondary/60">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 text-xs">
              <span className="min-w-0 truncate text-muted-foreground">
                Você está vendo como <strong className="text-foreground">{access.activeCompany?.name ?? "empresa"}</strong>
              </span>
              <Link to="/master" className="flex shrink-0 items-center gap-1 font-medium text-primary">
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar ao Painel Master
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-4 md:py-6">{children}</main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Navegação inferior"
      >
        <div className="grid" style={{ gridTemplateColumns: `repeat(${mobileNav.length}, minmax(0, 1fr))` }}>
          {mobileNav.map(({ to, label, icon: Icon }) => {
            const active = pathname === to || pathname.startsWith(`${to}/`);
            return (
              <Link
                key={to}
                to={to}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.4]" : "stroke-[1.8]"}`} />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
