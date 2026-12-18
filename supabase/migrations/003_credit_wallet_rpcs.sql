-- =============================================================================
-- ResumeCraft AI — Migration 003: Atomic Credit Wallet & Sync Conflict RPCs
-- =============================================================================

-- Transactional atomic credit adjustment (row-level lock + idempotency key)
-- Prevents concurrent race conditions, negative balances, and duplicate charges.
CREATE OR REPLACE FUNCTION public.adjust_ai_credits_atomic(
  p_user_id UUID,
  p_delta INTEGER,
  p_reason TEXT,
  p_idempotency_key TEXT,
  p_actor TEXT DEFAULT 'system'
)
RETURNS TABLE(ok BOOLEAN, duplicate BOOLEAN, balance_after INTEGER, error_code TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_balance INTEGER;
  v_next_balance INTEGER;
BEGIN
  IF p_delta = 0 THEN
    RETURN QUERY SELECT FALSE, FALSE, 0, 'ZERO_DELTA'::TEXT;
    RETURN;
  END IF;

  -- Check idempotency key first
  SELECT ct.balance_after INTO v_existing_balance
  FROM public.credit_transactions ct
  WHERE ct.user_id = p_user_id AND ct.idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN QUERY SELECT TRUE, TRUE, v_existing_balance, NULL::TEXT;
    RETURN;
  END IF;

  -- Ensure wallet row exists and acquire row-level lock
  INSERT INTO public.ai_credit_wallets (user_id, balance)
  VALUES (p_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance INTO v_existing_balance
  FROM public.ai_credit_wallets
  WHERE user_id = p_user_id
  FOR UPDATE;

  v_next_balance := v_existing_balance + p_delta;
  IF v_next_balance < 0 THEN
    RETURN QUERY SELECT FALSE, FALSE, v_existing_balance, 'INSUFFICIENT_CREDITS'::TEXT;
    RETURN;
  END IF;

  UPDATE public.ai_credit_wallets
  SET
    balance = v_next_balance,
    lifetime_purchased = lifetime_purchased + CASE WHEN p_delta > 0 THEN p_delta ELSE 0 END,
    lifetime_spent = lifetime_spent + CASE WHEN p_delta < 0 THEN ABS(p_delta) ELSE 0 END,
    updated_at = NOW()
  WHERE user_id = p_user_id;

  INSERT INTO public.credit_transactions (user_id, delta, balance_after, reason, idempotency_key, actor)
  VALUES (p_user_id, p_delta, v_next_balance, LEFT(p_reason, 160), LEFT(p_idempotency_key, 120), LEFT(p_actor, 120));

  RETURN QUERY SELECT TRUE, FALSE, v_next_balance, NULL::TEXT;
END;
$$;

-- Restrict direct client calls; only service_role (Workers / Server API) may mutate credits
REVOKE ALL ON FUNCTION public.adjust_ai_credits_atomic(UUID, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.adjust_ai_credits_atomic(UUID, INTEGER, TEXT, TEXT, TEXT) FROM anon, authenticated;

-- Optimistic concurrency save for Web + Native Android cross-device sync
CREATE OR REPLACE FUNCTION public.save_resume_with_revision(
  p_resume_id UUID,
  p_expected_revision INTEGER,
  p_title TEXT,
  p_template_id TEXT,
  p_design JSONB,
  p_content JSONB,
  p_device TEXT DEFAULT 'web'
)
RETURNS TABLE(ok BOOLEAN, new_revision INTEGER, conflict BOOLEAN, server_updated_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_current_rev INTEGER;
  v_updated TIMESTAMPTZ;
BEGIN
  SELECT revision, updated_at INTO v_current_rev, v_updated
  FROM public.resumes
  WHERE id = p_resume_id AND user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, 0, FALSE, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_current_rev <> p_expected_revision THEN
    RETURN QUERY SELECT FALSE, v_current_rev, TRUE, v_updated;
    RETURN;
  END IF;

  UPDATE public.resumes
  SET
    title = p_title,
    template_id = p_template_id,
    design = p_design,
    content = p_content,
    revision = v_current_rev + 1,
    last_device = p_device,
    updated_at = NOW()
  WHERE id = p_resume_id AND user_id = auth.uid()
  RETURNING revision, updated_at INTO v_current_rev, v_updated;

  RETURN QUERY SELECT TRUE, v_current_rev, FALSE, v_updated;
END;
$$;
