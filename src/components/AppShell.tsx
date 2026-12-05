import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Home, Users, Wallet, History, Settings } from "lucide-react";
import type { UserAccess } from "@/lib/fiado-queries";

const NAV_ITEMS = [
  { to: "/inicio", label: "Início", icon: Home },
  { to: "/clientes", label: "Clientes", icon: Users },
  { to: "/fiado", label: "Fiado", icon: Wallet },
  { to: "/historico", label: "Histórico", icon: History },
  { to: "/configuracoes", label: "Config.", icon: Settings },
] as const;

interface AppShellProps {
  access: UserAccess;
  children: ReactNode;
}

export function AppShell({ access, children }: AppShellProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-screen bg-background text-foreground pb-20 md:pb-8">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <Link to="/inicio" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              LF
            </span>
            <div className="leading-tight">
              <span className="block font-semibold tracking-tight text-foreground">LF Fiado</span>
              <span className="block text-[11px] text-muted-foreground">LF Bebidas</span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Navegação principal">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = pathname === to || pathname.startsWith(`${to}/`);
              return (
                <Link
                  key={to}
                  to={to}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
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

          <Link
            to="/configuracoes"
            className="flex items-center gap-2 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
          >
            <span className="max-w-[110px] truncate">{access.displayName}</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-4 md:py-6">{children}</main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Navegação inferior"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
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