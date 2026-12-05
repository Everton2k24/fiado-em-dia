export const BRASILIA_TZ = "America/Sao_Paulo";

export const PAYMENT_METHODS = [
  { value: "dinheiro", label: "Dinheiro" },
  { value: "pix", label: "Pix" },
  { value: "cartao", label: "Cartão" },
  { value: "outra", label: "Outra forma" },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];

export function paymentMethodLabel(method: string | null | undefined): string {
  const found = PAYMENT_METHODS.find((m) => m.value === method);
  return found ? found.label : "—";
}

export function formatCurrency(cents: number): string {
  const value = cents / 100;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

/**
 * Parses Brazilian currency input (e.g. "50", "50,5", "50,50", "1.250,00")
 * into positive integer cents. Returns null for empty, zero, negative, or invalid input.
 */
export function parseCurrencyInput(raw: string): number | null {
  const cleaned = raw.replace(/[R$\s]/g, "").trim();
  if (!cleaned) return null;

  let normalized: string;
  if (cleaned.includes(",")) {
    // Brazilian format: dots as thousands, comma as decimal
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else {
    normalized = cleaned;
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;

  const cents = Math.round(parsed * 100);
  return cents > 0 ? cents : null;
}

export function formatDateBR(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: BRASILIA_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function formatDateTimeBR(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: BRASILIA_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function normalizePhoneDigits(phone: string | null | undefined): string {
  return (phone ?? "").replace(/\D/g, "");
}

export interface BalanceTx {
  type: string;
  amount_cents: number;
  balance_effect_cents: number;
  status: string;
  occurred_at: string;
}

export interface CustomerTotals {
  balanceCents: number;
  totalPurchasesCents: number;
  totalPaymentsCents: number;
  lastMovementAt: string | null;
  transactionCount: number;
}

export function computeCustomerTotals(txs: BalanceTx[]): CustomerTotals {
  let balanceCents = 0;
  let totalPurchasesCents = 0;
  let totalPaymentsCents = 0;
  let lastMovementAt: string | null = null;

  for (const tx of txs) {
    balanceCents += tx.balance_effect_cents;
    if (tx.type === "purchase" && tx.status === "active") {
      totalPurchasesCents += tx.amount_cents;
    } else if (tx.type === "payment" && tx.status === "active") {
      totalPaymentsCents += tx.amount_cents;
    }
    if (!lastMovementAt || tx.occurred_at > lastMovementAt) {
      lastMovementAt = tx.occurred_at;
    }
  }

  return {
    balanceCents,
    totalPurchasesCents,
    totalPaymentsCents,
    lastMovementAt,
    transactionCount: txs.length,
  };
}

export interface DuplicateCandidate {
  id: string;
  name: string;
  phone: string | null;
}

export function findPotentialDuplicates(
  name: string,
  phone: string,
  existing: DuplicateCandidate[],
  excludeId?: string,
): DuplicateCandidate[] {
  const normName = normalizeText(name);
  const normPhone = normalizePhoneDigits(phone);
  if (normName.length < 3 && normPhone.length < 8) return [];

  return existing.filter((c) => {
    if (excludeId && c.id === excludeId) return false;
    const cName = normalizeText(c.name);
    const cPhone = normalizePhoneDigits(c.phone);
    const nameMatch = normName.length >= 3 && (cName === normName || cName.includes(normName) || normName.includes(cName));
    const phoneMatch = normPhone.length >= 8 && cPhone.length >= 8 && cPhone === normPhone;
    return nameMatch || phoneMatch;
  });
}