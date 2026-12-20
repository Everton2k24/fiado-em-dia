import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface CompanyRow {
  id: string;
  name: string;
  segment: string;
  phone: string | null;
  address: string | null;
  status: string;
  created_at: string;
  owners: { id: string; user_id: string; display_name: string; email: string | null }[];
}

export interface ProductRow {
  id: string;
  company_id: string;
  name: string;
  barcode: string | null;
  unit: string;
  category: string;
  sale_price_cents: number;
  cost_price_cents: number | null;
  active: boolean;
  created_at: string;
}

export interface SalePaymentRow {
  id: string;
  sale_id: string;
  method: "dinheiro" | "pix" | "cartao" | "fiado";
  amount_cents: number;
  received_cents: number | null;
  change_cents: number | null;
  customer_id: string | null;
}

export interface SaleItemRow {
  id: string;
  sale_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price_cents: number;
  cost_price_cents: number;
  subtotal_cents: number;
}

export interface SaleRow {
  id: string;
  company_id: string;
  mode: "quick" | "detailed";
  total_cents: number;
  cost_total_cents: number;
  notes: string | null;
  status: "active" | "cancelled";
  occurred_at: string;
  created_at: string;
  items: SaleItemRow[];
  payments: SalePaymentRow[];
}

export interface FinancialEntryRow {
  id: string;
  company_id: string;
  type: "income" | "expense";
  category: string;
  description: string;
  amount_cents: number;
  payment_method: string | null;
  occurred_at: string;
  created_at: string;
}

/** Vendas de hoje somando todas as empresas: a plataforma está viva? */
export const platformTodaySalesQueryOptions = () =>
  queryOptions({
    queryKey: ["platform-today-sales"],
    queryFn: async (): Promise<{ totalCents: number; count: number }> => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const { data, error } = await supabase
        .from("sales")
        .select("total_cents")
        .eq("status", "active")
        .gte("occurred_at", start.toISOString());
      if (error) throw error;
      const rows = data ?? [];
      return { totalCents: rows.reduce((sum, r) => sum + r.total_cents, 0), count: rows.length };
    },
  });

export interface PlatformActivity {
  /** Última movimentação (venda ou fiado) de cada empresa, em ISO. */
  lastMovementByCompany: Record<string, string>;
  /** Vendas mais recentes de todas as empresas, pra atividade recente. */
  recentSales: { companyId: string; totalCents: number; occurredAt: string }[];
}

/**
 * Movimentação da plataforma inteira: alimenta o alerta de empresas que
 * precisam de atenção e a atividade recente do Painel.
 */
export const platformActivityQueryOptions = () =>
  queryOptions({
    queryKey: ["platform-activity"],
    queryFn: async (): Promise<PlatformActivity> => {
      const [salesRes, txRes] = await Promise.all([
        supabase
          .from("sales")
          .select("company_id, total_cents, occurred_at, status")
          .order("occurred_at", { ascending: false })
          .limit(1000),
        supabase
          .from("transactions")
          .select("company_id, occurred_at")
          .not("company_id", "is", null)
          .order("occurred_at", { ascending: false })
          .limit(1000),
      ]);
      if (salesRes.error) throw salesRes.error;
      if (txRes.error) throw txRes.error;

      const lastMovementByCompany: Record<string, string> = {};
      const recentSales: PlatformActivity["recentSales"] = [];
      for (const sale of salesRes.data ?? []) {
        if (!lastMovementByCompany[sale.company_id] || sale.occurred_at > lastMovementByCompany[sale.company_id]) {
          lastMovementByCompany[sale.company_id] = sale.occurred_at;
        }
        if (sale.status === "active" && recentSales.length < 20) {
          recentSales.push({ companyId: sale.company_id, totalCents: sale.total_cents, occurredAt: sale.occurred_at });
        }
      }
      for (const tx of txRes.data ?? []) {
        if (!tx.company_id) continue;
        if (!lastMovementByCompany[tx.company_id] || tx.occurred_at > lastMovementByCompany[tx.company_id]) {
          lastMovementByCompany[tx.company_id] = tx.occurred_at;
        }
      }
      return { lastMovementByCompany, recentSales };
    },
  });

export const masterCompaniesQueryOptions = () =>
  queryOptions({
    queryKey: ["master-companies"],
    queryFn: async (): Promise<CompanyRow[]> => {
      const [compRes, memRes, profRes] = await Promise.all([
        supabase.from("companies").select("*").order("created_at", { ascending: false }),
        supabase.from("company_members").select("id, company_id, user_id, role"),
        supabase.from("profiles").select("id, display_name, email"),
      ]);
      if (compRes.error) throw compRes.error;
      if (memRes.error) throw memRes.error;

      const profileMap = new Map<string, { display_name: string; email: string | null }>();
      for (const p of profRes.data ?? []) {
        profileMap.set(p.id, { display_name: p.display_name || "Sem nome", email: p.email });
      }

      return (compRes.data ?? []).map((c) => {
        const owners = (memRes.data ?? [])
          .filter((m) => m.company_id === c.id)
          .map((m) => {
            const p = profileMap.get(m.user_id);
            return {
              id: m.id,
              user_id: m.user_id,
              display_name: p?.display_name ?? "Proprietário",
              email: p?.email ?? null,
            };
          });
        return { ...c, owners };
      });
    },
  });

export async function createCompany(input: {
  name: string;
  segment: string;
  phone?: string;
  address?: string;
}) {
  const { data: auth } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("companies")
    .insert({
      name: input.name.trim(),
      segment: input.segment.trim() || "Comércio",
      phone: input.phone?.trim() || null,
      address: input.address?.trim() || null,
      created_by: auth.user?.id ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/** Produtos de exemplo de um mercadinho, com preço de venda e de custo. */
const DEMO_PRODUCTS: { name: string; category: string; unit: string; sale: number; cost: number }[] = [
  { name: "Arroz branco 5kg", category: "Mercearia", unit: "un", sale: 2490, cost: 1990 },
  { name: "Feijão carioca 1kg", category: "Mercearia", unit: "un", sale: 749, cost: 590 },
  { name: "Açúcar cristal 1kg", category: "Mercearia", unit: "un", sale: 499, cost: 380 },
  { name: "Café torrado 500g", category: "Mercearia", unit: "un", sale: 1590, cost: 1250 },
  { name: "Óleo de soja 900ml", category: "Mercearia", unit: "un", sale: 799, cost: 640 },
  { name: "Leite integral 1L", category: "Laticínios", unit: "un", sale: 549, cost: 460 },
  { name: "Pão francês", category: "Padaria", unit: "un", sale: 75, cost: 45 },
  { name: "Refrigerante cola 2L", category: "Bebidas", unit: "un", sale: 999, cost: 720 },
  { name: "Macarrão espaguete 500g", category: "Mercearia", unit: "un", sale: 399, cost: 290 },
  { name: "Farinha de mandioca 1kg", category: "Mercearia", unit: "un", sale: 649, cost: 490 },
  { name: "Sabão em pó 800g", category: "Limpeza", unit: "un", sale: 1290, cost: 980 },
  { name: "Água sanitária 1L", category: "Limpeza", unit: "un", sale: 349, cost: 240 },
];

/**
 * Cria uma empresa de teste com produtos e clientes de exemplo, para o master
 * testar o sistema inteiro (caixa, fiado, painel, lucro) sem cadastrar nada
 * na mão. Sem dono vinculado: o master entra nela pelo botão "Abrir como
 * empresa". Depois é só excluir como qualquer empresa.
 */
export async function createDemoCompany() {
  const company = await createCompany({ name: "Mercadinho Teste", segment: "Mercadinho" });
  const companyId = (company as { id: string }).id;
  const { error: prodError } = await supabase.from("products").insert(
    DEMO_PRODUCTS.map((p) => ({
      company_id: companyId,
      name: p.name,
      barcode: null,
      unit: p.unit,
      category: p.category,
      sale_price_cents: p.sale,
      cost_price_cents: p.cost,
      active: true,
    })),
  );
  if (prodError) throw prodError;
  const { data: auth } = await supabase.auth.getUser();
  const { data: joao, error: custError } = await supabase
    .from("customers")
    .insert({
      company_id: companyId,
      name: "João Teste",
      phone: "(84) 99999-0001",
      identifier: null,
      notes: "Cliente de teste",
      created_by: auth.user?.id ?? null,
    })
    .select()
    .single();
  if (custError) throw custError;
  const { error: mariaError } = await supabase.from("customers").insert({
    company_id: companyId,
    name: "Maria Teste",
    phone: "(84) 99999-0002",
    identifier: null,
    notes: "Cliente de teste",
    created_by: auth.user?.id ?? null,
  });
  if (mariaError) throw mariaError;
  const { error: txError } = await supabase.from("transactions").insert({
    company_id: companyId,
    customer_id: (joao as { id: string }).id,
    type: "purchase",
    amount_cents: 4250,
    description: "Dívida inicial (saldo trazido do caderno)",
    occurred_at: new Date().toISOString(),
    client_request_id: crypto.randomUUID(),
  });
  if (txError) throw txError;
  return company;
}

export async function toggleCompanyStatus(id: string, currentStatus: string) {
  const nextStatus = currentStatus === "active" ? "inactive" : "active";
  const { error } = await supabase.from("companies").update({ status: nextStatus }).eq("id", id);
  if (error) throw error;
}

export async function updateCompanyDetails(
  id: string,
  input: { name: string; segment: string; phone: string; address: string },
) {
  const { error } = await supabase
    .from("companies")
    .update({
      name: input.name.trim(),
      segment: input.segment.trim(),
      phone: input.phone.trim() || null,
      address: input.address.trim() || null,
    })
    .eq("id", id);
  if (error) throw error;
}

export interface CompanyCheck {
  productsCount: number;
  customersCount: number;
  openDebtCents: number;
  debtorsCount: number;
  salesCount: number;
  salesTotalCents: number;
  salesTodayCents: number;
  salesMonthCents: number;
  lastMovementAt: string | null;
}

export interface DiagnosisFinding {
  severity: "problem" | "warning" | "info";
  title: string;
  detail: string;
  action?: string;
}

export interface CompanyDiagnosis {
  summary: CompanyCheck;
  findings: DiagnosisFinding[];
  dbResponseMs: number;
}

function listNames(names: string[], max = 5): string {
  const shown = names.slice(0, max).join(", ");
  return names.length > max ? `${shown} e mais ${names.length - max}` : shown;
}

/**
 * Checagem de uma empresa: varredura de diagnóstico, não só relatório.
 * Procura o que pode estar quebrando o uso (empresa desativada, sem dono,
 * preço zerado, fiado invisível, venda que não fecha...) e diz a causa e
 * o que fazer. Sob demanda: o botão dispara e sempre busca dado fresco.
 */
export const companyDiagnosisQueryOptions = (company: { id: string; status: string; ownersCount: number }) =>
  queryOptions({
    queryKey: ["company-diagnosis", company.id],
    staleTime: 0,
    queryFn: async (): Promise<CompanyDiagnosis> => {
      const startedAt = performance.now();
      const [prodRes, custRes, txRes, salesRes] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, sale_price_cents, cost_price_cents, active")
          .eq("company_id", company.id),
        supabase.from("customers").select("id, name, phone").eq("company_id", company.id),
        supabase
          .from("transactions")
          .select("customer_id, balance_effect_cents, occurred_at, status")
          .eq("company_id", company.id),
        supabase
          .from("sales")
          .select("id, total_cents, occurred_at, status, mode")
          .eq("company_id", company.id)
          .order("occurred_at", { ascending: false }),
      ]);
      if (prodRes.error) throw prodRes.error;
      if (custRes.error) throw custRes.error;
      if (txRes.error) throw txRes.error;
      if (salesRes.error) throw salesRes.error;

      const products = prodRes.data ?? [];
      const customers = custRes.data ?? [];
      const transactions = txRes.data ?? [];
      const sales = salesRes.data ?? [];
      const activeSales = sales.filter((s) => s.status === "active");

      // Integridade das vendas recentes: pagamento fecha com o total?
      // (A venda é gravada em etapas; se uma etapa falhar no meio, a venda
      // fica sem pagamento ou com valor que não fecha.)
      const recentSales = activeSales.slice(0, 100);
      const recentIds = recentSales.map((s) => s.id);
      const [itemsRes, paymentsRes, orphanRes] = await Promise.all([
        recentIds.length > 0
          ? supabase.from("sale_items").select("sale_id").in("sale_id", recentIds)
          : Promise.resolve({ data: [], error: null }),
        recentIds.length > 0
          ? supabase.from("sale_payments").select("sale_id, amount_cents").in("sale_id", recentIds)
          : Promise.resolve({ data: [], error: null }),
        customers.length > 0
          ? supabase
              .from("transactions")
              .select("id")
              .in(
                "customer_id",
                customers.map((c) => c.id),
              )
              .or(`company_id.is.null,company_id.neq.${company.id}`)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (itemsRes.error) throw itemsRes.error;
      if (paymentsRes.error) throw paymentsRes.error;
      if (orphanRes.error) throw orphanRes.error;
      const dbResponseMs = Math.round(performance.now() - startedAt);

      // Resumo (o que o dono vê)
      const balanceByCustomer = new Map<string, number>();
      let lastMovementAt: string | null = null;
      for (const tx of transactions) {
        if (tx.status === "active") {
          balanceByCustomer.set(
            tx.customer_id,
            (balanceByCustomer.get(tx.customer_id) ?? 0) + tx.balance_effect_cents,
          );
        }
        if (!lastMovementAt || tx.occurred_at > lastMovementAt) lastMovementAt = tx.occurred_at;
      }
      let openDebtCents = 0;
      let debtorsCount = 0;
      let creditCents = 0;
      let creditCount = 0;
      for (const balance of balanceByCustomer.values()) {
        if (balance > 0) {
          openDebtCents += balance;
          debtorsCount += 1;
        } else if (balance < 0) {
          creditCents += -balance;
          creditCount += 1;
        }
      }

      const now = new Date();
      let salesTotalCents = 0;
      let salesTodayCents = 0;
      let salesMonthCents = 0;
      for (const sale of activeSales) {
        salesTotalCents += sale.total_cents;
        const when = new Date(sale.occurred_at);
        if (when.getFullYear() === now.getFullYear() && when.getMonth() === now.getMonth()) {
          salesMonthCents += sale.total_cents;
          if (when.getDate() === now.getDate()) salesTodayCents += sale.total_cents;
        }
        if (!lastMovementAt || sale.occurred_at > lastMovementAt) lastMovementAt = sale.occurred_at;
      }

      // Diagnóstico: o que pode estar quebrando, a causa e o que fazer
      const findings: DiagnosisFinding[] = [];
      const activeProducts = products.filter((p) => p.active);

      if (company.status !== "active") {
        findings.push({
          severity: "problem",
          title: "Empresa desativada",
          detail: "O dono entra e não vê o comércio dele, porque empresa inativa não abre no sistema.",
          action: "Ativa a empresa no botão aqui embaixo.",
        });
      }
      if (company.ownersCount === 0) {
        findings.push({
          severity: "problem",
          title: "Nenhum dono vinculado",
          detail: "Ninguém consegue entrar como essa empresa. Só tu, pelo botão Abrir como empresa.",
          action: "Cria o login do dono na lista de empresas.",
        });
      }

      const orphanCount = (orphanRes.data ?? []).length;
      if (orphanCount > 0) {
        findings.push({
          severity: "problem",
          title: "Fiado invisível pro dono",
          detail: `${orphanCount} ${orphanCount === 1 ? "movimentação de fiado está" : "movimentações de fiado estão"} sem o vínculo com a empresa, então não ${orphanCount === 1 ? "aparece" : "aparecem"} na tela do dono e o saldo dele fica errado.`,
          action: "Isso precisa de correção no banco de dados.",
        });
      }

      const paidBySale = new Map<string, number>();
      for (const p of paymentsRes.data ?? []) {
        paidBySale.set(p.sale_id, (paidBySale.get(p.sale_id) ?? 0) + p.amount_cents);
      }
      const brokenSales = recentSales.filter((s) => (paidBySale.get(s.id) ?? 0) !== s.total_cents);
      if (brokenSales.length > 0) {
        findings.push({
          severity: "problem",
          title: "Venda que não fecha",
          detail: `${brokenSales.length} ${brokenSales.length === 1 ? "venda recente está" : "vendas recentes estão"} com o pagamento diferente do total da venda. Isso acontece quando a venda é interrompida no meio da gravação e bagunça o caixa e o financeiro.`,
          action: "Abre como empresa e confere essas vendas na aba Vendas.",
        });
      }

      const zeroPrice = activeProducts.filter((p) => p.sale_price_cents <= 0);
      if (zeroPrice.length > 0) {
        findings.push({
          severity: "problem",
          title: "Produto com preço zerado",
          detail: `${listNames(zeroPrice.map((p) => p.name))} ${zeroPrice.length === 1 ? "está" : "estão"} sem preço de venda. No caixa, ${zeroPrice.length === 1 ? "esse produto sai" : "esses produtos saem"} de graça e a conta fecha errada.`,
          action: "Abre como empresa e corrige o preço na aba Produtos.",
        });
      }

      const itemsBySale = new Set((itemsRes.data ?? []).map((i) => i.sale_id));
      const detailedWithoutItems = recentSales.filter((s) => s.mode === "detailed" && !itemsBySale.has(s.id));
      if (detailedWithoutItems.length > 0) {
        findings.push({
          severity: "warning",
          title: "Venda detalhada sem itens",
          detail: `${detailedWithoutItems.length} ${detailedWithoutItems.length === 1 ? "venda detalhada recente não tem" : "vendas detalhadas recentes não têm"} nenhum item gravado. O total existe, mas não dá pra saber o que foi vendido.`,
        });
      }

      const futureLimit = Date.now() + 86_400_000;
      const futureCount =
        transactions.filter((tx) => new Date(tx.occurred_at).getTime() > futureLimit).length +
        sales.filter((s) => new Date(s.occurred_at).getTime() > futureLimit).length;
      if (futureCount > 0) {
        findings.push({
          severity: "warning",
          title: "Movimentação com data futura",
          detail: `${futureCount} ${futureCount === 1 ? "registro está" : "registros estão"} com data no futuro, o que bagunça os relatórios por dia e mês.`,
        });
      }

      if (creditCount > 0) {
        findings.push({
          severity: "warning",
          title: "Cliente com saldo a favor",
          detail: `${creditCount} ${creditCount === 1 ? "cliente pagou" : "clientes pagaram"} mais do que devia${creditCount === 1 ? "" : "m"} no fiado, somando ${(creditCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} de crédito. Pode ser pagamento lançado errado ou adiantamento combinado.`,
        });
      }

      const noCost = activeProducts.filter((p) => !p.cost_price_cents || p.cost_price_cents <= 0);
      if (noCost.length > 0) {
        findings.push({
          severity: "warning",
          title: "Produto sem custo cadastrado",
          detail: `${noCost.length} ${noCost.length === 1 ? "produto está" : "produtos estão"} sem preço de custo, então o lucro dessas vendas não calcula direito.`,
          action: "Abre como empresa e completa o custo na aba Produtos.",
        });
      }

      const nameCount = new Map<string, number>();
      for (const p of activeProducts) {
        const key = p.name.trim().toLowerCase();
        nameCount.set(key, (nameCount.get(key) ?? 0) + 1);
      }
      const duplicated = [...nameCount.entries()].filter(([, n]) => n > 1).map(([name]) => name);
      if (duplicated.length > 0) {
        findings.push({
          severity: "warning",
          title: "Produto cadastrado em dobro",
          detail: `${listNames(duplicated)} ${duplicated.length === 1 ? "aparece" : "aparecem"} mais de uma vez no cadastro. No caixa, o dono pode pegar o errado e o preço pode não bater.`,
        });
      }

      const phoneCount = new Map<string, number>();
      for (const c of customers) {
        const phone = (c.phone ?? "").replace(/\D/g, "");
        if (phone) phoneCount.set(phone, (phoneCount.get(phone) ?? 0) + 1);
      }
      const duplicatedPhones = [...phoneCount.values()].filter((n) => n > 1).length;
      if (duplicatedPhones > 0) {
        findings.push({
          severity: "warning",
          title: "Cliente cadastrado em dobro",
          detail: `${duplicatedPhones} ${duplicatedPhones === 1 ? "telefone aparece" : "telefones aparecem"} em mais de um cliente. A dívida pode estar dividida entre os cadastros e o dono se confunde na hora de cobrar.`,
        });
      }

      if (activeProducts.length === 0) {
        findings.push({
          severity: "warning",
          title: "Nenhum produto cadastrado",
          detail: "Sem produto, o caixa detalhado não tem o que buscar e o dono só consegue vender no modo avulso.",
        });
      }
      if (customers.length === 0) {
        findings.push({
          severity: "info",
          title: "Nenhum cliente cadastrado",
          detail: "O fiado ainda não foi usado nessa empresa.",
        });
      }

      const daysSinceMovement = lastMovementAt
        ? Math.floor((Date.now() - new Date(lastMovementAt).getTime()) / 86_400_000)
        : null;
      if (company.status === "active" && daysSinceMovement === null) {
        findings.push({
          severity: "warning",
          title: "Empresa ativa, mas sem uso",
          detail: "Nenhuma venda nem movimentação de fiado até agora. Pode ser que o dono ainda não tenha começado ou tenha travado em alguma tela.",
          action: "Vale chamar o dono e perguntar se ele conseguiu usar.",
        });
      } else if (daysSinceMovement !== null && daysSinceMovement > 7) {
        findings.push({
          severity: "warning",
          title: `Sem movimentação há ${daysSinceMovement} dias`,
          detail: "A empresa parou de registrar vendas e fiado. Pode ser férias, problema no celular ou o dono desistindo do sistema.",
          action: "Vale chamar o dono pra saber o que houve.",
        });
      }

      findings.push({
        severity: "info",
        title: "Banco de dados respondeu",
        detail: `A varredura leu produtos, clientes, fiado e vendas em ${dbResponseMs} ms. Se o problema do dono é travamento, não é o banco fora do ar agora.`,
      });

      return {
        summary: {
          productsCount: products.length,
          customersCount: customers.length,
          openDebtCents,
          debtorsCount,
          salesCount: activeSales.length,
          salesTotalCents,
          salesTodayCents,
          salesMonthCents,
          lastMovementAt,
        },
        findings,
        dbResponseMs,
      };
    },
  });

export async function deleteCompany(id: string) {
  // customers e transactions têm FK RESTRICT para companies: apagam-se primeiro.
  // O resto (produtos, vendas, itens, pagamentos, financeiro, membros) tem CASCADE,
  // mas apaga-se explicitamente para não depender disso.
  // Membros podem apagar movimentações das próprias empresas; masters, de qualquer empresa.
  // Primeiro busca os clientes da empresa: movimentações antigas (como os
  // testes da LF Bebidas) podem ter company_id nulo e não seriam apagadas
  // pelo filtro de empresa — mas o banco bloqueia apagar um cliente que
  // ainda tenha movimentações.
  const { data: companyCustomers, error: custListError } = await supabase
    .from("customers")
    .select("id")
    .eq("company_id", id);
  if (custListError) throw custListError;
  const customerIds = (companyCustomers ?? []).map((c) => c.id);

  const { error: txError } = await supabase.from("transactions").delete().eq("company_id", id);
  if (txError) {
    throw new Error(
      "Não foi possível apagar as movimentações antigas: falta a permissão de exclusão no banco de dados (tabela transactions). Desative a empresa por enquanto que ela some da tela, e peça para a Lovable criar essa permissão.",
    );
  }
  if (customerIds.length > 0) {
    const { error: txCustError } = await supabase
      .from("transactions")
      .delete()
      .in("customer_id", customerIds);
    if (txCustError) throw txCustError;
  }
  // O delete com RLS pode "dar certo" sem apagar nada quando a política não
  // casa — confere se sobrou alguma movimentação dos clientes da empresa
  // antes de continuar, porque o banco impede apagar clientes com movimentações.
  if (customerIds.length > 0) {
    const { count: remainingTx, error: countError } = await supabase
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .in("customer_id", customerIds);
    if (countError) throw countError;
    if ((remainingTx ?? 0) > 0) {
      throw new Error(
        `Ainda há ${remainingTx} movimentações dos clientes da empresa que o banco não deixou apagar. A permissão de exclusão da tabela transactions não está valendo — peça para a Lovable verificar se ela foi aplicada de verdade.`,
      );
    }
  }
  const tables = [
    "customers",
    "financial_entries",
    "sale_payments",
    "sale_items",
    "sales",
    "products",
    "company_members",
  ] as const;
  for (const table of tables) {
    const { error } = await supabase.from(table).delete().eq("company_id", id);
    if (error) throw error;
  }
  const { error } = await supabase.from("companies").delete().eq("id", id);
  if (error) throw error;
}

export async function createCompanyOwnerLogin(
  companyId: string,
  input: { name: string; email: string; password: string },
) {
  const cleanEmail = input.email.trim().toLowerCase();
  if (input.name.trim().length < 2) throw new Error("Informe o nome do dono.");
  if (!cleanEmail.includes("@")) throw new Error("Informe um e-mail válido.");
  if (input.password.length < 6) throw new Error("A senha precisa ter pelo menos 6 caracteres.");

  // Guarda a sessão do master: o signUp pode trocar a sessão se a confirmação
  // de e-mail estiver desligada; depois ela é restaurada.
  const {
    data: { session: masterSession },
  } = await supabase.auth.getSession();

  const { error: signUpError } = await supabase.auth.signUp({
    email: cleanEmail,
    password: input.password,
    options: { data: { display_name: input.name.trim() } },
  });
  if (signUpError) throw signUpError;

  if (masterSession) {
    const { error: restoreError } = await supabase.auth.setSession({
      access_token: masterSession.access_token,
      refresh_token: masterSession.refresh_token,
    });
    if (restoreError) {
      throw new Error(
        "Login do dono criado, mas sua sessão de master foi encerrada. Entre novamente com seu login para vincular o dono.",
      );
    }
  }

  await assignCompanyOwnerByEmail(companyId, cleanEmail);
}

export async function assignCompanyOwnerByEmail(companyId: string, email: string) {
  const cleanEmail = email.trim().toLowerCase();
  const { data: profiles, error: pErr } = await supabase
    .from("profiles")
    .select("id, email")
    .ilike("email", cleanEmail)
    .limit(1);
  if (pErr) throw pErr;
  const target = profiles?.[0];
  if (!target) {
    throw new Error("Nenhuma conta encontrada com esse e-mail. Peça ao proprietário para criar a conta primeiro.");
  }

  const { error: mErr } = await supabase
    .from("company_members")
    .upsert({ company_id: companyId, user_id: target.id, role: "owner" }, { onConflict: "company_id,user_id" });
  if (mErr) throw mErr;

  await supabase.from("user_roles").upsert({ user_id: target.id, role: "owner" }, { onConflict: "user_id,role" });
}

export async function removeCompanyOwner(membershipId: string) {
  const { error } = await supabase.from("company_members").delete().eq("id", membershipId);
  if (error) throw error;
}

export const productsQueryOptions = (companyId: string | null) =>
  queryOptions({
    queryKey: ["products", companyId],
    enabled: Boolean(companyId),
    queryFn: async (): Promise<ProductRow[]> => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("company_id", companyId)
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as ProductRow[];
    },
  });

export async function upsertProduct(input: {
  id?: string;
  companyId: string;
  name: string;
  barcode?: string;
  unit: string;
  category: string;
  salePriceCents: number;
  costPriceCents: number | null;
  active?: boolean;
}) {
  const payload = {
    company_id: input.companyId,
    name: input.name.trim(),
    barcode: input.barcode?.trim() || null,
    unit: input.unit.trim() || "un",
    category: input.category.trim() || "Geral",
    sale_price_cents: input.salePriceCents,
    cost_price_cents: input.costPriceCents,
    active: input.active ?? true,
  };
  if (input.id) {
    const { error } = await supabase.from("products").update(payload).eq("id", input.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("products").insert(payload);
    if (error) throw error;
  }
}

export const salesQueryOptions = (companyId: string | null) =>
  queryOptions({
    queryKey: ["sales", companyId],
    enabled: Boolean(companyId),
    queryFn: async (): Promise<SaleRow[]> => {
      if (!companyId) return [];
      const [salesRes, itemsRes, payRes] = await Promise.all([
        supabase.from("sales").select("*").eq("company_id", companyId).order("occurred_at", { ascending: false }),
        supabase.from("sale_items").select("*").eq("company_id", companyId),
        supabase.from("sale_payments").select("*").eq("company_id", companyId),
      ]);
      if (salesRes.error) throw salesRes.error;
      if (itemsRes.error) throw itemsRes.error;
      if (payRes.error) throw payRes.error;

      const itemsBySale = new Map<string, SaleItemRow[]>();
      for (const it of itemsRes.data ?? []) {
        const list = itemsBySale.get(it.sale_id) ?? [];
        list.push({ ...it, quantity: Number(it.quantity) });
        itemsBySale.set(it.sale_id, list);
      }

      const payBySale = new Map<string, SalePaymentRow[]>();
      for (const p of payRes.data ?? []) {
        const list = payBySale.get(p.sale_id) ?? [];
        list.push(p as SalePaymentRow);
        payBySale.set(p.sale_id, list);
      }

      return (salesRes.data ?? []).map((s) => ({
        ...s,
        mode: s.mode as "quick" | "detailed",
        status: s.status as "active" | "cancelled",
        items: itemsBySale.get(s.id) ?? [],
        payments: payBySale.get(s.id) ?? [],
      }));
    },
  });

export async function createSale(input: {
  companyId: string;
  mode: "quick" | "detailed";
  totalCents: number;
  costTotalCents: number;
  notes?: string;
  items: {
    productId: string | null;
    productName: string;
    quantity: number;
    unitPriceCents: number;
    costPriceCents: number;
    subtotalCents: number;
  }[];
  payments: {
    method: "dinheiro" | "pix" | "cartao" | "fiado";
    amountCents: number;
    receivedCents?: number | null;
    changeCents?: number | null;
    customerId?: string | null;
  }[];
}) {
  const { data: auth } = await supabase.auth.getUser();
  const { data: sale, error: sErr } = await supabase
    .from("sales")
    .insert({
      company_id: input.companyId,
      mode: input.mode,
      total_cents: input.totalCents,
      cost_total_cents: input.costTotalCents,
      notes: input.notes?.trim() || null,
      created_by: auth.user?.id ?? null,
    })
    .select()
    .single();
  if (sErr) throw sErr;

  if (input.items.length > 0) {
    const { error: iErr } = await supabase.from("sale_items").insert(
      input.items.map((it) => ({
        sale_id: sale.id,
        company_id: input.companyId,
        product_id: it.productId,
        product_name: it.productName,
        quantity: it.quantity,
        unit_price_cents: it.unitPriceCents,
        cost_price_cents: it.costPriceCents,
        subtotal_cents: it.subtotalCents,
      })),
    );
    if (iErr) throw iErr;
  }

  const { error: pErr } = await supabase.from("sale_payments").insert(
    input.payments.map((p) => ({
      sale_id: sale.id,
      company_id: input.companyId,
      method: p.method,
      amount_cents: p.amountCents,
      received_cents: p.receivedCents ?? null,
      change_cents: p.changeCents ?? null,
      customer_id: p.customerId ?? null,
    })),
  );
  if (pErr) throw pErr;

  // Fiado no caixa é apenas forma de pagamento: não cria dívida no módulo de fiado (regra do proprietário).
  return sale;
}

export async function updateSale(input: {
  id: string;
  notes: string | null;
  status: "active" | "cancelled";
}) {
  const { error } = await supabase
    .from("sales")
    .update({ notes: input.notes?.trim() || null, status: input.status })
    .eq("id", input.id);
  if (error) throw error;
}

export const financialEntriesQueryOptions = (companyId: string | null) =>
  queryOptions({
    queryKey: ["financial-entries", companyId],
    enabled: Boolean(companyId),
    queryFn: async (): Promise<FinancialEntryRow[]> => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("financial_entries")
        .select("*")
        .eq("company_id", companyId)
        .order("occurred_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as FinancialEntryRow[];
    },
  });

export async function createFinancialEntry(input: {
  companyId: string;
  type: "income" | "expense";
  category: string;
  description: string;
  amountCents: number;
  paymentMethod?: string;
  occurredAt?: string;
}) {
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await supabase.from("financial_entries").insert({
    company_id: input.companyId,
    type: input.type,
    category: input.category.trim() || "Geral",
    description: input.description.trim(),
    amount_cents: input.amountCents,
    payment_method: input.paymentMethod || null,
    occurred_at: input.occurredAt ?? new Date().toISOString(),
    created_by: auth.user?.id ?? null,
  });
  if (error) throw error;
}

export async function deleteFinancialEntry(id: string) {
  const { error } = await supabase.from("financial_entries").delete().eq("id", id);
  if (error) throw error;
}