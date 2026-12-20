import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { computeCustomerTotals, type CustomerTotals, type PaymentMethod } from "@/lib/format";

export type AppRole = "master" | "owner" | "admin" | "operator";

export interface CompanySummary {
  id: string;
  name: string;
  segment: string;
  status: string;
}

export interface UserAccess {
  userId: string;
  email: string;
  displayName: string;
  roles: AppRole[];
  isMaster: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  isMember: boolean;
  companies: CompanySummary[];
  activeCompanyId: string | null;
  activeCompany: CompanySummary | null;
}

const ACTIVE_COMPANY_KEY = "comercio_pro_active_company_id";

export function getStoredCompanyId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_COMPANY_KEY);
}

export function setStoredCompanyId(companyId: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ACTIVE_COMPANY_KEY, companyId);
}

export interface CustomerRow {
  id: string;
  name: string;
  phone: string | null;
  identifier: string | null;
  notes: string | null;
  status: "active" | "inactive";
  created_at: string;
  updated_at: string;
}

export interface CustomerWithTotals extends CustomerRow {
  totals: CustomerTotals;
}

export interface TransactionRow {
  id: string;
  customer_id: string;
  type: "purchase" | "payment" | "reversal";
  amount_cents: number;
  balance_effect_cents: number;
  description: string | null;
  payment_method: PaymentMethod | null;
  occurred_at: string;
  created_at: string;
  created_by: string | null;
  status: "active" | "reversed";
  correction_reference_id: string | null;
  customer_name?: string;
  creator_name?: string;
}

export interface TeamMemberRow {
  id: string;
  display_name: string;
  email: string | null;
  created_at: string;
  roles: AppRole[];
}

/**
 * Diz se o usuário logado é master, lendo o próprio papel no banco.
 * Usado nas telas de entrada (index/auth) para o master cair no Painel
 * Master em vez da interface de uma empresa.
 */
export async function isCurrentUserMaster(): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "master")
    .maybeSingle();
  return Boolean(data);
}

const VIEWING_AS_COMPANY_KEY = "meucaixa-viewing-as-company";

/**
 * Marca se o master está vendo o sistema como uma empresa (botão "Abrir como
 * empresa"). Enquanto a marca existe, o /inicio mostra a empresa; sem ela, o
 * master cai no Painel Master. Vive só na aba atual (sessionStorage).
 */
export function isViewingAsCompany(): boolean {
  try {
    return sessionStorage.getItem(VIEWING_AS_COMPANY_KEY) === "1";
  } catch {
    return false;
  }
}

export function setViewingAsCompany(value: boolean) {
  try {
    if (value) sessionStorage.setItem(VIEWING_AS_COMPANY_KEY, "1");
    else sessionStorage.removeItem(VIEWING_AS_COMPANY_KEY);
  } catch {
    /* armazenamento indisponível: segue sem a marca */
  }
}

/**
 * Guarda das telas da empresa: o master só vê a interface da empresa quando
 * entrou como empresa (botão "Abrir como empresa"). Sem isso, cai no Painel
 * Master — as duas interfaces ficam separadas de verdade.
 */
export async function requireCompanyView(context: { queryClient: QueryClient }) {
  const access = await context.queryClient.ensureQueryData(userAccessQueryOptions());
  if (access?.isMaster && !isViewingAsCompany()) {
    throw redirect({ to: "/master" });
  }
}

export const userAccessQueryOptions = () =>
  queryOptions({
    queryKey: ["user-access"],
    queryFn: async (): Promise<UserAccess | null> => {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (error || !user) return null;

      const [{ data: profile }, { data: rolesData }, { data: companiesData }] = await Promise.all([
        supabase.from("profiles").select("display_name, email").eq("id", user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase.from("companies").select("id, name, segment, status").order("name", { ascending: true }),
      ]);

      const roles = (rolesData ?? []).map((r) => r.role as AppRole);
      const isMaster = roles.includes("master");
      const companies = (companiesData ?? []) as CompanySummary[];
      const isOwner = roles.includes("owner") || companies.length > 0;
      const isAdmin = isMaster || roles.includes("admin");
      const isMember = isMaster || isOwner || isAdmin || roles.includes("operator");

      const storedId = getStoredCompanyId();
      const activeCompany =
        companies.find((c) => c.id === storedId && c.status === "active") ??
        companies.find((c) => c.status === "active") ??
        null;

      return {
        userId: user.id,
        email: profile?.email ?? user.email ?? "",
        displayName: profile?.display_name || user.email?.split("@")[0] || "Usuário",
        roles,
        isMaster,
        isOwner,
        isAdmin,
        isMember,
        companies,
        activeCompanyId: activeCompany?.id ?? null,
        activeCompany,
      };
    },
    staleTime: 30_000,
  });

export const fiadoDataQueryOptions = (companyId?: string | null) =>
  queryOptions({
    queryKey: ["fiado-data", companyId === null ? "none" : (companyId ?? "all")],
    queryFn: async (): Promise<{
      customers: CustomerWithTotals[];
      transactions: TransactionRow[];
    }> => {
      // Sem empresa ativa não há o que mostrar — e sem filtrar, os dados de
      // uma empresa desativada continuariam aparecendo.
      if (companyId === null) return { customers: [], transactions: [] };
      let custQuery = supabase.from("customers").select("*").order("name", { ascending: true });
      let txQuery = supabase.from("transactions").select("*").order("occurred_at", { ascending: false });
      if (companyId) {
        custQuery = custQuery.eq("company_id", companyId);
        txQuery = txQuery.eq("company_id", companyId);
      }
      const [customersRes, txRes, profilesRes] = await Promise.all([
        custQuery,
        txQuery,
        supabase.from("profiles").select("id, display_name"),
      ]);

      if (customersRes.error) throw customersRes.error;
      if (txRes.error) throw txRes.error;

      const profileMap = new Map<string, string>();
      for (const p of profilesRes.data ?? []) {
        profileMap.set(p.id, p.display_name || "Equipe");
      }

      const customerMap = new Map<string, string>();
      const txByCustomer = new Map<string, TransactionRow[]>();

      const rawCustomers = (customersRes.data ?? []) as CustomerRow[];
      for (const c of rawCustomers) {
        customerMap.set(c.id, c.name);
        txByCustomer.set(c.id, []);
      }

      const transactions: TransactionRow[] = (txRes.data ?? []).map((t) => {
        const row: TransactionRow = {
          id: t.id,
          customer_id: t.customer_id,
          type: t.type as TransactionRow["type"],
          amount_cents: t.amount_cents,
          balance_effect_cents: t.balance_effect_cents,
          description: t.description,
          payment_method: t.payment_method as PaymentMethod | null,
          occurred_at: t.occurred_at,
          created_at: t.created_at,
          created_by: t.created_by,
          status: t.status as TransactionRow["status"],
          correction_reference_id: t.correction_reference_id,
          customer_name: customerMap.get(t.customer_id) ?? "Cliente",
          creator_name: t.created_by ? (profileMap.get(t.created_by) ?? "Equipe") : "—",
        };
        const list = txByCustomer.get(t.customer_id);
        if (list) list.push(row);
        return row;
      });

      const customers: CustomerWithTotals[] = rawCustomers.map((c) => ({
        ...c,
        totals: computeCustomerTotals(txByCustomer.get(c.id) ?? []),
      }));

      return { customers, transactions };
    },
    staleTime: 10_000,
  });

export const teamMembersQueryOptions = () =>
  queryOptions({
    queryKey: ["team-members"],
    queryFn: async (): Promise<TeamMemberRow[]> => {
      const [profilesRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("id, display_name, email, created_at").order("created_at", { ascending: true }),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      if (profilesRes.error) throw profilesRes.error;
      if (rolesRes.error) throw rolesRes.error;

      const roleMap = new Map<string, AppRole[]>();
      for (const r of rolesRes.data ?? []) {
        const list = roleMap.get(r.user_id) ?? [];
        list.push(r.role as AppRole);
        roleMap.set(r.user_id, list);
      }

      return (profilesRes.data ?? []).map((p) => ({
        id: p.id,
        display_name: p.display_name || "Sem nome",
        email: p.email,
        created_at: p.created_at,
        roles: roleMap.get(p.id) ?? [],
      }));
    },
  });

export async function createCustomer(input: {
  companyId?: string | null;
  name: string;
  phone?: string;
  identifier?: string;
  notes?: string;
}) {
  const { data: auth } = await supabase.auth.getUser();
  const companyId = input.companyId ?? getStoredCompanyId();
  const { data, error } = await supabase
    .from("customers")
    .insert({
      company_id: companyId,
      name: input.name.trim(),
      phone: input.phone?.trim() || null,
      identifier: input.identifier?.trim() || null,
      notes: input.notes?.trim() || null,
      created_by: auth.user?.id ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateCustomer(
  id: string,
  input: {
    name: string;
    phone?: string | null;
    identifier?: string | null;
    notes?: string | null;
    status?: "active" | "inactive";
  },
) {
  const { error } = await supabase
    .from("customers")
    .update({
      name: input.name.trim(),
      phone: input.phone?.trim() || null,
      identifier: input.identifier?.trim() || null,
      notes: input.notes?.trim() || null,
      ...(input.status ? { status: input.status } : {}),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function createPurchase(input: {
  companyId?: string | null;
  customerId: string;
  amountCents: number;
  description?: string;
  occurredAt?: string;
  clientRequestId: string;
}) {
  const companyId = input.companyId ?? getStoredCompanyId();
  const { error } = await supabase.from("transactions").insert({
    company_id: companyId,
    customer_id: input.customerId,
    type: "purchase",
    amount_cents: input.amountCents,
    description: input.description?.trim() || null,
    occurred_at: input.occurredAt ?? new Date().toISOString(),
    client_request_id: input.clientRequestId,
  });
  if (error) throw error;
}

export async function createPayment(input: {
  companyId?: string | null;
  customerId: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
  description?: string;
  occurredAt?: string;
  clientRequestId: string;
}) {
  const companyId = input.companyId ?? getStoredCompanyId();
  const { error } = await supabase.from("transactions").insert({
    company_id: companyId,
    customer_id: input.customerId,
    type: "payment",
    amount_cents: input.amountCents,
    payment_method: input.paymentMethod,
    description: input.description?.trim() || null,
    occurred_at: input.occurredAt ?? new Date().toISOString(),
    client_request_id: input.clientRequestId,
  });
  if (error) throw error;
}

export async function createReversal(input: {
  companyId?: string | null;
  originalTransactionId: string;
  customerId: string;
  amountCents: number;
  reason: string;
  clientRequestId: string;
}) {
  const companyId = input.companyId ?? getStoredCompanyId();
  const { error } = await supabase.from("transactions").insert({
    company_id: companyId,
    customer_id: input.customerId,
    type: "reversal",
    amount_cents: input.amountCents,
    description: input.reason.trim() || "Estorno de lançamento",
    correction_reference_id: input.originalTransactionId,
    client_request_id: input.clientRequestId,
  });
  if (error) throw error;
}