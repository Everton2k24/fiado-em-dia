-- 1. Companies table
CREATE TABLE public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  segment text NOT NULL DEFAULT 'Comércio',
  phone text,
  address text,
  status text NOT NULL DEFAULT 'active',
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.companies TO authenticated;
GRANT ALL ON public.companies TO service_role;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- 2. Company members (owners linked to companies)
CREATE TABLE public.company_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'owner',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, user_id)
);

CREATE INDEX company_members_user_company_idx ON public.company_members (user_id, company_id);
CREATE INDEX company_members_company_idx ON public.company_members (company_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_members TO authenticated;
GRANT ALL ON public.company_members TO service_role;
ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;

-- 3. Security definer helper: returns company_ids for current user
CREATE OR REPLACE FUNCTION public.user_company_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT company_id
  FROM public.company_members
  WHERE user_id = (SELECT auth.uid())
$$;

REVOKE EXECUTE ON FUNCTION public.user_company_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_company_ids() TO authenticated, service_role;

-- 4. RLS for companies & company_members
CREATE POLICY "Members and masters can read companies"
ON public.companies FOR SELECT TO authenticated
USING (
  id IN (SELECT public.user_company_ids())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

CREATE POLICY "Masters can insert companies"
ON public.companies FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Masters and owners can update companies"
ON public.companies FOR UPDATE TO authenticated
USING (
  id IN (SELECT public.user_company_ids())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
)
WITH CHECK (
  id IN (SELECT public.user_company_ids())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

CREATE POLICY "Masters can delete companies"
ON public.companies FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Users read own memberships and masters read all"
ON public.company_members FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

CREATE POLICY "Masters can insert company_members"
ON public.company_members FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Masters can update company_members"
ON public.company_members FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'master')))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Masters can delete company_members"
ON public.company_members FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'master')));

-- Allow masters to read all profiles (to assign owners by email)
DROP POLICY IF EXISTS "Users read own profile and store members read team profiles" ON public.profiles;
CREATE POLICY "Users read own profile and masters read all profiles"
ON public.profiles FOR SELECT TO authenticated
USING (
  (SELECT auth.uid()) = id
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
  OR (SELECT public.is_store_member((SELECT auth.uid())))
);

-- Allow masters to manage user_roles too
DROP POLICY IF EXISTS "Users can read own roles and admins read all" ON public.user_roles;
CREATE POLICY "Users read own roles and admins or masters read all"
ON public.user_roles FOR SELECT TO authenticated
USING (
  (SELECT auth.uid()) = user_id
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

DROP POLICY IF EXISTS "Admins can insert roles" ON public.user_roles;
CREATE POLICY "Admins or masters can insert roles"
ON public.user_roles FOR INSERT TO authenticated
WITH CHECK (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

DROP POLICY IF EXISTS "Admins can update roles" ON public.user_roles;
CREATE POLICY "Admins or masters can update roles"
ON public.user_roles FOR UPDATE TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
)
WITH CHECK (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

DROP POLICY IF EXISTS "Admins can delete roles" ON public.user_roles;
CREATE POLICY "Admins or masters can delete roles"
ON public.user_roles FOR DELETE TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

-- 5. Add company_id to customers & transactions and enforce tenant isolation
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS customers_company_id_idx ON public.customers (company_id);

ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS transactions_company_id_idx ON public.transactions (company_id, occurred_at DESC);

DROP POLICY IF EXISTS "Store members can read customers" ON public.customers;
DROP POLICY IF EXISTS "Store members can insert customers" ON public.customers;
DROP POLICY IF EXISTS "Store members can update customers" ON public.customers;
DROP POLICY IF EXISTS "Admins can delete customers without transactions" ON public.customers;

CREATE POLICY "Company members and masters can read customers"
ON public.customers FOR SELECT TO authenticated
USING (
  company_id IN (SELECT public.user_company_ids())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

CREATE POLICY "Company members and masters can insert customers"
ON public.customers FOR INSERT TO authenticated
WITH CHECK (
  company_id IN (SELECT public.user_company_ids())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

CREATE POLICY "Company members and masters can update customers"
ON public.customers FOR UPDATE TO authenticated
USING (
  company_id IN (SELECT public.user_company_ids())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
)
WITH CHECK (
  company_id IN (SELECT public.user_company_ids())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

CREATE POLICY "Company members and masters can delete customers"
ON public.customers FOR DELETE TO authenticated
USING (
  company_id IN (SELECT public.user_company_ids())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

DROP POLICY IF EXISTS "Store members can read transactions" ON public.transactions;
DROP POLICY IF EXISTS "Store members can insert transactions" ON public.transactions;

CREATE POLICY "Company members and masters can read transactions"
ON public.transactions FOR SELECT TO authenticated
USING (
  company_id IN (SELECT public.user_company_ids())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

CREATE POLICY "Company members and masters can insert transactions"
ON public.transactions FOR INSERT TO authenticated
WITH CHECK (
  company_id IN (SELECT public.user_company_ids())
  OR (SELECT public.has_role((SELECT auth.uid()), 'master'))
);

-- 6. Products table
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  barcode text,
  unit text NOT NULL DEFAULT 'un',
  category text NOT NULL DEFAULT 'Geral',
  sale_price_cents integer NOT NULL CHECK (sale_price_cents > 0),
  cost_price_cents integer CHECK (cost_price_cents IS NULL OR cost_price_cents >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX products_company_name_idx ON public.products (company_id, name);
CREATE INDEX products_company_barcode_idx ON public.products (company_id, barcode) WHERE barcode IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members and masters can read products"
ON public.products FOR SELECT TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can insert products"
ON public.products FOR INSERT TO authenticated
WITH CHECK (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can update products"
ON public.products FOR UPDATE TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')))
WITH CHECK (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can delete products"
ON public.products FOR DELETE TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

-- 7. Sales table
CREATE TABLE public.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  mode text NOT NULL DEFAULT 'quick',
  total_cents integer NOT NULL CHECK (total_cents > 0),
  cost_total_cents integer NOT NULL DEFAULT 0 CHECK (cost_total_cents >= 0),
  notes text,
  status text NOT NULL DEFAULT 'active',
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sales_company_occurred_idx ON public.sales (company_id, occurred_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales TO authenticated;
GRANT ALL ON public.sales TO service_role;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members and masters can read sales"
ON public.sales FOR SELECT TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can insert sales"
ON public.sales FOR INSERT TO authenticated
WITH CHECK (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can update sales"
ON public.sales FOR UPDATE TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')))
WITH CHECK (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can delete sales"
ON public.sales FOR DELETE TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

-- 8. Sale items table
CREATE TABLE public.sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  quantity numeric(10,3) NOT NULL CHECK (quantity > 0),
  unit_price_cents integer NOT NULL CHECK (unit_price_cents > 0),
  cost_price_cents integer NOT NULL DEFAULT 0 CHECK (cost_price_cents >= 0),
  subtotal_cents integer NOT NULL CHECK (subtotal_cents > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sale_items_sale_idx ON public.sale_items (sale_id);
CREATE INDEX sale_items_company_idx ON public.sale_items (company_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sale_items TO authenticated;
GRANT ALL ON public.sale_items TO service_role;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members and masters can read sale_items"
ON public.sale_items FOR SELECT TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can insert sale_items"
ON public.sale_items FOR INSERT TO authenticated
WITH CHECK (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can update sale_items"
ON public.sale_items FOR UPDATE TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')))
WITH CHECK (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can delete sale_items"
ON public.sale_items FOR DELETE TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

-- 9. Sale payments table (supports single and split payments)
CREATE TABLE public.sale_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  method text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  received_cents integer,
  change_cents integer,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sale_payments_sale_idx ON public.sale_payments (sale_id);
CREATE INDEX sale_payments_company_idx ON public.sale_payments (company_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sale_payments TO authenticated;
GRANT ALL ON public.sale_payments TO service_role;
ALTER TABLE public.sale_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members and masters can read sale_payments"
ON public.sale_payments FOR SELECT TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can insert sale_payments"
ON public.sale_payments FOR INSERT TO authenticated
WITH CHECK (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can update sale_payments"
ON public.sale_payments FOR UPDATE TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')))
WITH CHECK (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can delete sale_payments"
ON public.sale_payments FOR DELETE TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

-- 10. Financial entries table (manual income & expenses)
CREATE TABLE public.financial_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('income', 'expense')),
  category text NOT NULL DEFAULT 'Geral',
  description text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  payment_method text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX financial_entries_company_occurred_idx ON public.financial_entries (company_id, occurred_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_entries TO authenticated;
GRANT ALL ON public.financial_entries TO service_role;
ALTER TABLE public.financial_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members and masters can read financial_entries"
ON public.financial_entries FOR SELECT TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can insert financial_entries"
ON public.financial_entries FOR INSERT TO authenticated
WITH CHECK (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can update financial_entries"
ON public.financial_entries FOR UPDATE TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')))
WITH CHECK (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

CREATE POLICY "Company members and masters can delete financial_entries"
ON public.financial_entries FOR DELETE TO authenticated
USING (company_id IN (SELECT public.user_company_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'master')));

-- 11. Bootstrap LF Bebidas as first company and promote Everton to master
DO $$
DECLARE
  v_everton_id uuid;
  v_company_id uuid;
BEGIN
  SELECT id INTO v_everton_id FROM public.profiles WHERE lower(email) = '1everton0800@gmail.com' LIMIT 1;

  INSERT INTO public.companies (name, segment, status, created_by)
  VALUES ('LF Bebidas', 'Depósito de Bebidas', 'active', v_everton_id)
  RETURNING id INTO v_company_id;

  UPDATE public.customers SET company_id = v_company_id WHERE company_id IS NULL;
  UPDATE public.transactions SET company_id = v_company_id WHERE company_id IS NULL;

  IF v_everton_id IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (v_everton_id, 'master')
    ON CONFLICT DO NOTHING;

    INSERT INTO public.company_members (company_id, user_id, role)
    VALUES (v_company_id, v_everton_id, 'owner')
    ON CONFLICT DO NOTHING;
  END IF;
END $$;