import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { computeCustomerTotals, type CustomerTotals, type PaymentMethod } from "@/lib/format";

export type AppRole = "admin" | "operator";

export interface UserAccess {
  userId: string;
  email: string;
  displayName: string;
  roles: AppRole[];
  isAdmin: boolean;
  isMember: boolean;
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

export const userAccessQueryOptions = () =>
  queryOptions({
    queryKey: ["user-access"],
    queryFn: async (): Promise<UserAccess | null> => {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (error || !user) return null;

      const [{ data: profile }, { data: rolesData }] = await Promise.all([
        supabase.from("profiles").select("display_name, email").eq("id", user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user.id),
      ]);

      const roles = (rolesData ?? []).map((r) => r.role as AppRole);
      const isAdmin = roles.includes("admin");
      const isMember = isAdmin || roles.includes("operator");

      return {
        userId: user.id,
        email: profile?.email ?? user.email ?? "",
        displayName: profile?.display_name || user.email?.split("@")[0] || "Usuário",
        roles,
        isAdmin,
        isMember,
      };
    },
    staleTime: 30_000,
  });

export const fiadoDataQueryOptions = () =>
  queryOptions({
    queryKey: ["fiado-data"],
    queryFn: async (): Promise<{
      customers: CustomerWithTotals[];
      transactions: TransactionRow[];
    }> => {
      const [customersRes, txRes, profilesRes] = await Promise.all([
        supabase.from("customers").select("*").order("name", { ascending: true }),
        supabase.from("transactions").select("*").order("occurred_at", { ascending: false }),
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
  name: string;
  phone?: string;
  identifier?: string;
  notes?: string;
}) {
  const { data: auth } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("customers")
    .insert({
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
  customerId: string;
  amountCents: number;
  description?: string;
  occurredAt?: string;
  clientRequestId: string;
}) {
  const { error } = await supabase.from("transactions").insert({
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
  customerId: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
  description?: string;
  occurredAt?: string;
  clientRequestId: string;
}) {
  const { error } = await supabase.from("transactions").insert({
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
  originalTransactionId: string;
  customerId: string;
  amountCents: number;
  reason: string;
  clientRequestId: string;
}) {
  const { error } = await supabase.from("transactions").insert({
    customer_id: input.customerId,
    type: "reversal",
    amount_cents: input.amountCents,
    description: input.reason.trim() || "Estorno de lançamento",
    correction_reference_id: input.originalTransactionId,
    client_request_id: input.clientRequestId,
  });
  if (error) throw error;
}