-- =============================================================================
-- ResumeCraft AI — Migration 002: Row Level Security (RLS) & Private Storage
-- =============================================================================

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

-- Enable RLS on ALL application tables (default deny)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resume_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uploaded_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.export_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ats_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_credit_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_tickets ENABLE ROW LEVEL SECURITY;

-- Profiles: users read/update only safe own fields (never role/plan/ad_free/status)
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "profiles_update_own_safe" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT role FROM public.profiles WHERE id = auth.uid())
    AND plan = (SELECT plan FROM public.profiles WHERE id = auth.uid())
    AND ad_free = (SELECT ad_free FROM public.profiles WHERE id = auth.uid())
    AND status = (SELECT status FROM public.profiles WHERE id = auth.uid())
  );

-- Resumes & Versions: strict owner isolation
CREATE POLICY "resumes_owner_all" ON public.resumes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "resume_versions_owner_read" ON public.resume_versions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "resume_versions_owner_insert" ON public.resume_versions
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "resume_versions_owner_delete" ON public.resume_versions
  FOR DELETE USING (auth.uid() = user_id);

-- Uploaded documents, exports, ATS history: owner isolation
CREATE POLICY "uploaded_docs_owner_all" ON public.uploaded_documents
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "export_history_owner_read_insert" ON public.export_history
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "export_history_owner_insert" ON public.export_history
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "ats_history_owner_all" ON public.ats_history
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Public read-only metadata tables (writable ONLY by admin / service role)
CREATE POLICY "templates_public_read" ON public.templates FOR SELECT USING (TRUE);
CREATE POLICY "templates_admin_write" ON public.templates FOR ALL USING (public.is_admin());

CREATE POLICY "feature_flags_public_read" ON public.feature_flags FOR SELECT USING (TRUE);
CREATE POLICY "feature_flags_admin_write" ON public.feature_flags FOR ALL USING (public.is_admin());

CREATE POLICY "app_versions_public_read" ON public.app_versions FOR SELECT USING (TRUE);
CREATE POLICY "app_versions_admin_write" ON public.app_versions FOR ALL USING (public.is_admin());

-- Credit wallets, transactions, subscriptions, payments: read-only to owner (mutations via server/RPC ONLY)
CREATE POLICY "wallets_owner_read" ON public.ai_credit_wallets
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "credit_tx_owner_read" ON public.credit_transactions
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "ai_usage_owner_read" ON public.ai_usage_logs
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "subscriptions_owner_read" ON public.subscriptions
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "payments_owner_read" ON public.payment_transactions
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

-- Admin-only tables
CREATE POLICY "admin_settings_admin_only" ON public.admin_settings
  FOR ALL USING (public.is_admin());

CREATE POLICY "audit_logs_admin_read" ON public.audit_logs
  FOR SELECT USING (public.is_admin());

-- Feedback tickets: users can submit & view their own; admins manage all
CREATE POLICY "feedback_owner_select" ON public.feedback_tickets
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "feedback_owner_insert" ON public.feedback_tickets
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "feedback_admin_update" ON public.feedback_tickets
  FOR UPDATE USING (public.is_admin());

-- Private Supabase Storage Buckets (owner folder prefix: <user_id>/<filename>)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('resume-documents', 'resume-documents', FALSE, 10485760, ARRAY['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'image/png', 'image/jpeg', 'image/webp']),
  ('profile-photos', 'profile-photos', FALSE, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "storage_resume_docs_owner" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'resume-documents' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'resume-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "storage_profile_photos_owner" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
