-- 1. Role enum and user_roles table
CREATE TYPE public.app_role AS ENUM ('admin', 'operator');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE INDEX user_roles_user_id_idx ON public.user_roles (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- 2. Security definer role helpers
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.is_store_member(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin', 'operator')
  )
$$;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_store_member(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_store_member(uuid) TO authenticated, service_role;

CREATE POLICY "Users can read own roles and admins read all"
  ON public.user_roles FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id OR (select public.has_role((select auth.uid()), 'admin')));

CREATE POLICY "Admins can insert roles"
  ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE POLICY "Admins can update roles"
  ON public.user_roles FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE POLICY "Admins can delete roles"
  ON public.user_roles FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

-- 3. Profiles table
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own profile and store members read team profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING ((select auth.uid()) = id OR (select public.is_store_member((select auth.uid()))));

CREATE POLICY "Users insert own profile"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, email)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
      NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
      NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
      split_part(COALESCE(NEW.email, ''), '@', 1)
    ),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Shared updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Customers table
CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  phone text,
  identifier text,
  notes text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX customers_name_idx ON public.customers (name);
CREATE INDEX customers_status_idx ON public.customers (status);
CREATE INDEX customers_created_by_idx ON public.customers (created_by);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.customers TO authenticated;
GRANT ALL ON public.customers TO service_role;

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Store members can read customers"
  ON public.customers FOR SELECT TO authenticated
  USING ((select public.is_store_member((select auth.uid()))));

CREATE POLICY "Store members can insert customers"
  ON public.customers FOR INSERT TO authenticated
  WITH CHECK ((select public.is_store_member((select auth.uid()))));

CREATE POLICY "Store members can update customers"
  ON public.customers FOR UPDATE TO authenticated
  USING ((select public.is_store_member((select auth.uid()))))
  WITH CHECK ((select public.is_store_member((select auth.uid()))));

CREATE POLICY "Admins can delete customers without transactions"
  ON public.customers FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE TRIGGER customers_set_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Transactions table (centavos inteiros, imutável)
CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  type text NOT NULL CHECK (type IN ('purchase', 'payment', 'reversal')),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  balance_effect_cents integer NOT NULL DEFAULT 0,
  description text,
  payment_method text CHECK (payment_method IN ('dinheiro', 'pix', 'cartao', 'outra')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reversed')),
  correction_reference_id uuid REFERENCES public.transactions(id) ON DELETE RESTRICT,
  client_request_id text UNIQUE
);

CREATE INDEX transactions_customer_occurred_idx ON public.transactions (customer_id, occurred_at DESC);
CREATE INDEX transactions_occurred_idx ON public.transactions (occurred_at DESC);
CREATE INDEX transactions_created_by_idx ON public.transactions (created_by);
CREATE INDEX transactions_correction_ref_idx ON public.transactions (correction_reference_id);

GRANT SELECT, INSERT ON public.transactions TO authenticated;
GRANT ALL ON public.transactions TO service_role;

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Store members can read transactions"
  ON public.transactions FOR SELECT TO authenticated
  USING ((select public.is_store_member((select auth.uid()))));

CREATE POLICY "Store members can insert transactions"
  ON public.transactions FOR INSERT TO authenticated
  WITH CHECK ((select public.is_store_member((select auth.uid()))));

-- Validation & balance effect trigger on transactions
CREATE OR REPLACE FUNCTION public.validate_and_apply_transaction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_balance integer;
  v_orig record;
BEGIN
  IF NEW.created_by IS NULL THEN
    NEW.created_by := auth.uid();
  END IF;

  IF NEW.type = 'purchase' THEN
    IF NEW.payment_method IS NOT NULL THEN
      RAISE EXCEPTION 'Compras no fiado não devem informar forma de pagamento';
    END IF;
    NEW.balance_effect_cents := NEW.amount_cents;
    NEW.status := 'active';

  ELSIF NEW.type = 'payment' THEN
    IF NEW.payment_method IS NULL THEN
      RAISE EXCEPTION 'Informe a forma de pagamento';
    END IF;
    SELECT COALESCE(SUM(balance_effect_cents), 0)
      INTO v_current_balance
      FROM public.transactions
      WHERE customer_id = NEW.customer_id;

    IF NEW.amount_cents > v_current_balance THEN
      RAISE EXCEPTION 'O valor do pagamento não pode ultrapassar o saldo pendente';
    END IF;

    NEW.balance_effect_cents := -NEW.amount_cents;
    NEW.status := 'active';

  ELSIF NEW.type = 'reversal' THEN
    IF NEW.correction_reference_id IS NULL THEN
      RAISE EXCEPTION 'Estorno exige referência ao lançamento original';
    END IF;

    SELECT id, customer_id, type, amount_cents, balance_effect_cents, status
      INTO v_orig
      FROM public.transactions
      WHERE id = NEW.correction_reference_id
      FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Lançamento original não encontrado';
    END IF;

    IF v_orig.type = 'reversal' THEN
      RAISE EXCEPTION 'Não é possível estornar um estorno';
    END IF;

    IF v_orig.status = 'reversed' THEN
      RAISE EXCEPTION 'Este lançamento já foi estornado';
    END IF;

    NEW.customer_id := v_orig.customer_id;
    NEW.amount_cents := v_orig.amount_cents;
    NEW.balance_effect_cents := -v_orig.balance_effect_cents;
    NEW.payment_method := NULL;
    NEW.status := 'active';

    UPDATE public.transactions
      SET status = 'reversed'
      WHERE id = v_orig.id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER transactions_before_insert
  BEFORE INSERT ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.validate_and_apply_transaction();

-- Block deleting customers that have transactions
CREATE OR REPLACE FUNCTION public.prevent_customer_delete_with_transactions()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.transactions WHERE customer_id = OLD.id) THEN
    RAISE EXCEPTION 'Não é possível excluir um cliente com movimentações financeiras. Utilize a inativação.';
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER customers_prevent_delete_with_tx
  BEFORE DELETE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.prevent_customer_delete_with_transactions();
