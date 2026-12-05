import { describe, expect, it } from "vitest";
import {
  computeCustomerTotals,
  findPotentialDuplicates,
  formatCurrency,
  formatDateBR,
  parseCurrencyInput,
} from "@/lib/format";

describe("LF Controle de Fiado — regras de negócio", () => {
  it("calcula saldo como soma das compras menos pagamentos (exemplo da especificação)", () => {
    const totals = computeCustomerTotals([
      { type: "purchase", amount_cents: 5000, balance_effect_cents: 5000, status: "active", occurred_at: "2026-12-01T12:00:00Z" },
      { type: "purchase", amount_cents: 3000, balance_effect_cents: 3000, status: "active", occurred_at: "2026-12-02T12:00:00Z" },
      { type: "payment", amount_cents: 2000, balance_effect_cents: -2000, status: "active", occurred_at: "2026-12-03T12:00:00Z" },
    ]);
    expect(totals.balanceCents).toBe(6000);
    expect(totals.totalPurchasesCents).toBe(8000);
    expect(totals.totalPaymentsCents).toBe(2000);
  });

  it("recalcula saldo corretamente após estorno rastreável", () => {
    const totals = computeCustomerTotals([
      { type: "purchase", amount_cents: 5000, balance_effect_cents: 5000, status: "reversed", occurred_at: "2026-12-01T12:00:00Z" },
      { type: "reversal", amount_cents: 5000, balance_effect_cents: -5000, status: "active", occurred_at: "2026-12-01T13:00:00Z" },
      { type: "purchase", amount_cents: 3000, balance_effect_cents: 3000, status: "active", occurred_at: "2026-12-02T12:00:00Z" },
    ]);
    expect(totals.balanceCents).toBe(3000);
    expect(totals.totalPurchasesCents).toBe(3000);
  });

  it("converte entradas monetárias brasileiras em centavos inteiros e rejeita valores inválidos", () => {
    expect(parseCurrencyInput("50")).toBe(5000);
    expect(parseCurrencyInput("50,5")).toBe(5050);
    expect(parseCurrencyInput("1.250,75")).toBe(125075);
    expect(parseCurrencyInput("0")).toBeNull();
    expect(parseCurrencyInput("-10")).toBeNull();
    expect(parseCurrencyInput("abc")).toBeNull();
    expect(formatCurrency(6000)).toContain("60,00");
  });

  it("detecta possíveis clientes duplicados por nome (sem acento) ou telefone", () => {
    const existing = [
      { id: "1", name: "João da Silva", phone: "(11) 99999-1234" },
      { id: "2", name: "Maria Oliveira", phone: null },
    ];
    expect(findPotentialDuplicates("Joao da Silva", "", existing)).toHaveLength(1);
    expect(findPotentialDuplicates("Outro Nome", "11999991234", existing)).toHaveLength(1);
    expect(findPotentialDuplicates("Carlos Souza", "11988887777", existing)).toHaveLength(0);
  });

  it("formata datas no padrão brasileiro DD/MM/AAAA no fuso de Brasília", () => {
    // 2026-12-05T01:30:00Z é 04/12/2026 22:30 em Brasília (UTC-3)
    expect(formatDateBR("2026-12-05T01:30:00Z")).toBe("04/12/2026");
  });
});