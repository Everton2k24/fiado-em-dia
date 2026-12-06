import { BRASILIA_TZ } from "@/lib/format";

export type PeriodFilter = "dia" | "quinzena" | "mes" | "ano";

export const PERIOD_LABELS: Record<PeriodFilter, string> = {
  dia: "Hoje",
  quinzena: "Quinzena",
  mes: "Mês",
  ano: "Ano",
};

export function getBrasiliaDateParts(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BRASILIA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  return { year: get("year"), month: get("month"), day: get("day") };
}

export function isInPeriod(isoDate: string, period: PeriodFilter, now = new Date()): boolean {
  const target = getBrasiliaDateParts(new Date(isoDate));
  const current = getBrasiliaDateParts(now);

  if (period === "dia") {
    return target.year === current.year && target.month === current.month && target.day === current.day;
  }
  if (period === "quinzena") {
    if (target.year !== current.year || target.month !== current.month) return false;
    const currentHalf = current.day <= 15 ? 1 : 2;
    const targetHalf = target.day <= 15 ? 1 : 2;
    return currentHalf === targetHalf;
  }
  if (period === "mes") {
    return target.year === current.year && target.month === current.month;
  }
  return target.year === current.year;
}

export function computeSplitPaymentBalance(totalCents: number, parts: { amountCents: number }[]): number {
  const paid = parts.reduce((acc, p) => acc + p.amountCents, 0);
  return totalCents - paid;
}

export function computeCashChange(amountDueCents: number, receivedCents: number): number {
  return Math.max(0, receivedCents - amountDueCents);
}

export interface FinancialClosureInput {
  sales: { total_cents: number; cost_total_cents: number; status: string }[];
  entries: { type: "income" | "expense"; amount_cents: number }[];
  fiadoPaymentsCents: number;
  fiadoOpenBalanceCents: number;
}

export interface FinancialClosureSummary {
  grossSalesCents: number;
  estimatedCostCents: number;
  manualIncomeCents: number;
  expensesCents: number;
  fiadoPaymentsCents: number;
  fiadoOpenBalanceCents: number;
  estimatedProfitCents: number;
}

export function computeFinancialClosure(input: FinancialClosureInput): FinancialClosureSummary {
  const activeSales = input.sales.filter((s) => s.status === "active");
  const grossSalesCents = activeSales.reduce((acc, s) => acc + s.total_cents, 0);
  const estimatedCostCents = activeSales.reduce((acc, s) => acc + s.cost_total_cents, 0);
  const manualIncomeCents = input.entries
    .filter((e) => e.type === "income")
    .reduce((acc, e) => acc + e.amount_cents, 0);
  const expensesCents = input.entries
    .filter((e) => e.type === "expense")
    .reduce((acc, e) => acc + e.amount_cents, 0);

  const estimatedProfitCents =
    grossSalesCents + manualIncomeCents - estimatedCostCents - expensesCents;

  return {
    grossSalesCents,
    estimatedCostCents,
    manualIncomeCents,
    expensesCents,
    fiadoPaymentsCents: input.fiadoPaymentsCents,
    fiadoOpenBalanceCents: input.fiadoOpenBalanceCents,
    estimatedProfitCents,
  };
}