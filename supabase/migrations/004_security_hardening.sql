-- =============================================================================
-- ResumeCraft AI — Migration 004: Security Hardening & Multi-Currency Minor Units
-- Additive migration safe for existing installations.
-- =============================================================================

-- RC-031: Store exact minor units (paise/cents/yen) alongside amount_inr
ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS amount_minor BIGINT;

-- RC-001: Ensure signup trigger never grants admin role from hardcoded email
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, role)
  VALUES (
    NEW.id,
    LOWER(COALESCE(NEW.email, '')),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, 'Member'), '@', 1)),
    'user'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.ai_credit_wallets (user_id, balance)
  VALUES (NEW.id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- RC-001: Ensure is_admin() requires a confirmed auth.users email
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    INNER JOIN auth.users u ON u.id = p.id
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
      AND p.status = 'active'
      AND u.email_confirmed_at IS NOT NULL
  );
$$;
