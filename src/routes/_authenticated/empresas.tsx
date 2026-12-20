import { createFileRoute, Outlet } from "@tanstack/react-router";

// Área das empresas do master: a lista (index) e a página de cada empresa.
export const Route = createFileRoute("/_authenticated/empresas")({
  component: () => <Outlet />,
});
