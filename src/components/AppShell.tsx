import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Home, Users, Wallet, Settings, ShoppingCart, Package, Receipt, Landmark, ShieldCheck } from "lucide-react";
import { setStoredCompanyId, setViewingAsCompany } from "@/lib/fiado-queries";
import { useQueryClient } from "@tanstack/react-query";
import type { UserAccess } from "@/lib/fiado-queries";

const NAV_ITEMS = [
  { to: "/inicio", label: "Início", icon: Home },
  { to: "/caixa", label: "Caixa", icon: ShoppingCart },
  { to: "/vendas", label: "Vendas", icon: Receipt },
  { to: "/produtos", label: "Produtos", icon: Package },
  { to: "/fiado", label: "Fiado", icon: Wallet },
  { to: "/clientes", label: "Clientes", icon: Users },
  { to: "/financeiro", label: "Financeiro", icon: Landmark },
  { to: "/configuracoes", label: "Config.", icon: Settings },
] as const;
const MOBILE_NAV = ["/inicio", "/caixa", "/vendas", "/fiado", "/master", "/configuracoes"];

interface AppShellProps {
  access: UserAccess;
  children: ReactNode;
}

export function AppShell({ access, children }: AppShellProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const queryClient = useQueryClient();
  const nav = access.isMaster ? [...NAV_ITEMS, { to: "/master", label: "Master", icon: ShieldCheck } as const] : NAV_ITEMS;
  const mobileNav = nav.filter((n) => MOBILE_NAV.includes(n.to));

  return (
    <div className="min-h-screen bg-background text-foreground pb-20 md:pb-8">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 justify-between px-4">
          <Link to={access.isMaster ? "/master" : "/inicio"} className="flex items-center gap-2.5">
            <img src="/logo-meucaixa.webp" alt="MeuCaixa" className="h-8 w-8 rounded-lg" />
            <div className="min-w-0 leading-tight">
              <span className="block font-semibold tracking-tight text-foreground">MeuCaixa</span>
              <span className="block max-w-[140px] truncate text-[11px] text-muted-foreground">{access.activeCompany?.name ?? "Nenhuma empresa"}</span>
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

          {access.companies.length > 1 && (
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
      </header>

      <main className="mx-auto max-w-6xl px-4 py-4 md:py-6">{children}</main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Navegação inferior"
      >
        <div className={`grid ${mobileNav.length > 5 ? "grid-cols-6" : "grid-cols-5"}`}>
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