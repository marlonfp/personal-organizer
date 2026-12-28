-- Command Center - Supabase Schema
-- Execute este script no SQL Editor do Supabase

-- ============================================
-- 1. TABELAS
-- ============================================

-- SaaS Ideas
CREATE TABLE IF NOT EXISTS public.saas_ideas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid(),
    title TEXT NOT NULL,
    problem_statement TEXT NOT NULL,
    target_audience TEXT NOT NULL,
    monetization_model TEXT NOT NULL,
    potential_score SMALLINT NOT NULL CHECK (potential_score BETWEEN 1 AND 5),
    effort_score SMALLINT NOT NULL CHECK (effort_score BETWEEN 1 AND 5),
    status TEXT NOT NULL CHECK (status IN ('nova', 'validando', 'descartada', 'promovida')) DEFAULT 'nova',
    promoted_project_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- SaaS Projects
CREATE TABLE IF NOT EXISTS public.saas_projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid(),
    name TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL CHECK (status IN ('ideia', 'mvp', 'em_desenvolvimento', 'producao', 'pausado')) DEFAULT 'ideia',
    repo_url TEXT,
    deploy_url TEXT,
    mrr_target NUMERIC(12,2),
    priority SMALLINT NOT NULL CHECK (priority BETWEEN 1 AND 3) DEFAULT 2,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- SaaS Tasks
CREATE TABLE IF NOT EXISTS public.saas_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid(),
    project_id UUID NOT NULL REFERENCES public.saas_projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('feature', 'bug', 'infra', 'marketing')),
    priority TEXT NOT NULL CHECK (priority IN ('alta', 'media', 'baixa')),
    is_done BOOLEAN NOT NULL DEFAULT FALSE,
    due_date DATE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Drakkar Deals
CREATE TABLE IF NOT EXISTS public.drakkar_deals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid(),
    client_name TEXT NOT NULL,
    country_region TEXT,
    boat_model TEXT NOT NULL,
    stage TEXT NOT NULL CHECK (stage IN ('lead', 'proposta', 'negociacao', 'pedido_fechado', 'perdido')) DEFAULT 'lead',
    deal_value NUMERIC(14,2),
    currency TEXT NOT NULL CHECK (currency IN ('BRL', 'USD', 'EUR')) DEFAULT 'BRL',
    commission_rate NUMERIC(5,2) DEFAULT 5.00,
    expected_payment_days INT DEFAULT 30,
    closed_at DATE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Drakkar Commissions
CREATE TABLE IF NOT EXISTS public.drakkar_commissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid(),
    deal_id UUID NOT NULL UNIQUE REFERENCES public.drakkar_deals(id) ON DELETE CASCADE,
    commission_amount NUMERIC(14,2) NOT NULL,
    currency TEXT NOT NULL CHECK (currency IN ('BRL', 'USD', 'EUR')),
    expected_payment_date DATE NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('prevista', 'faturada', 'paga')) DEFAULT 'prevista',
    paid_at DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Financial Settings
CREATE TABLE IF NOT EXISTS public.financial_settings (
    user_id UUID PRIMARY KEY DEFAULT auth.uid(),
    initial_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
    initial_balance_date DATE NOT NULL DEFAULT CURRENT_DATE
);

-- Financial Transactions
CREATE TABLE IF NOT EXISTS public.financial_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid(),
    description TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('entrada', 'saida')),
    category TEXT NOT NULL,
    amount NUMERIC(14,2) NOT NULL,
    due_date DATE NOT NULL,
    is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
    recurrence_group_id UUID,
    is_paid BOOLEAN NOT NULL DEFAULT FALSE,
    commission_id UUID REFERENCES public.drakkar_commissions(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- GED Documents
CREATE TABLE IF NOT EXISTS public.ged_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid(),
    file_name TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL CHECK (file_size >= 0),
    storage_path TEXT NOT NULL,
    tags TEXT[] DEFAULT '{}',
    folder_path TEXT,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_public BOOLEAN DEFAULT FALSE,
    expires_at TIMESTAMPTZ
);

-- Drakkar Deal Contacts
CREATE TABLE IF NOT EXISTS public.drakkar_deal_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid(),
    deal_id UUID NOT NULL REFERENCES public.drakkar_deals(id) ON DELETE CASCADE,
    contact_name TEXT NOT NULL,
    contact_email TEXT,
    contact_phone TEXT,
    role_title TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 2. ÍNDICES PARA PERFORMANCE
-- ============================================

CREATE INDEX IF NOT EXISTS idx_saas_ideas_user_id ON public.saas_ideas(user_id);
CREATE INDEX IF NOT EXISTS idx_saas_projects_user_id ON public.saas_projects(user_id);
CREATE INDEX IF NOT EXISTS idx_saas_tasks_user_id ON public.saas_tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_saas_tasks_project_id ON public.saas_tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_drakkar_deals_user_id ON public.drakkar_deals(user_id);
CREATE INDEX IF NOT EXISTS idx_drakkar_deals_stage ON public.drakkar_deals(stage);
CREATE INDEX IF NOT EXISTS idx_drakkar_commissions_user_id ON public.drakkar_commissions(user_id);
CREATE INDEX IF NOT EXISTS idx_drakkar_commissions_deal_id ON public.drakkar_commissions(deal_id);
CREATE INDEX IF NOT EXISTS idx_drakkar_commissions_expected_payment_date ON public.drakkar_commissions(expected_payment_date);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_user_id ON public.financial_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_due_date ON public.financial_transactions(due_date);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_recurrence_group_id ON public.financial_transactions(recurrence_group_id);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_commission_id ON public.financial_transactions(commission_id);
CREATE INDEX IF NOT EXISTS idx_ged_documents_user_id ON public.ged_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_ged_documents_uploaded_at ON public.ged_documents(uploaded_at);
CREATE INDEX IF NOT EXISTS idx_ged_documents_tags ON public.ged_documents USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_drakkar_deal_contacts_deal_id ON public.drakkar_deal_contacts(deal_id);
CREATE INDEX IF NOT EXISTS idx_drakkar_deal_contacts_user_id ON public.drakkar_deal_contacts(user_id);

-- ============================================
-- 3. TRIGGER PARA COMISSÕES AUTOMÁTICAS
-- ============================================

CREATE OR REPLACE FUNCTION public.handle_drakkar_deal_closed()
RETURNS TRIGGER AS $$
BEGIN
    -- Preencher closed_at se mudou para 'pedido_fechado'
    IF NEW.stage = 'pedido_fechado' THEN
        NEW.closed_at = COALESCE(NEW.closed_at, CURRENT_DATE);

        -- UPSERT na tabela de comissões
        INSERT INTO public.drakkar_commissions (
            user_id,
            deal_id,
            commission_amount,
            currency,
            expected_payment_date,
            status
        ) VALUES (
            NEW.user_id,
            NEW.id,
            ROUND(NEW.deal_value * (NEW.commission_rate / 100.0), 2),
            NEW.currency,
            NEW.closed_at + NEW.expected_payment_days,
            'prevista'
        )
        ON CONFLICT (deal_id) DO UPDATE SET
            commission_amount = EXCLUDED.commission_amount,
            currency = EXCLUDED.currency,
            expected_payment_date = EXCLUDED.expected_payment_date,
            status = CASE
                WHEN drakkar_commissions.status = 'paga' THEN 'paga'
                ELSE 'prevista'
            END;
    END IF;

    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_drakkar_deal_closed ON public.drakkar_deals;
CREATE TRIGGER trigger_drakkar_deal_closed
    BEFORE INSERT OR UPDATE ON public.drakkar_deals
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_drakkar_deal_closed();

-- ============================================
-- 4. ROW LEVEL SECURITY (RLS)
-- ============================================

-- Habilitar RLS em todas as tabelas
ALTER TABLE public.saas_ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drakkar_deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drakkar_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ged_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drakkar_deal_contacts ENABLE ROW LEVEL SECURITY;

-- Políticas: usuário só vê/edita seus próprios dados
-- Usar DROP IF EXISTS para evitar erros ao reexecutar o script
DROP POLICY IF EXISTS "Users can manage own saas_ideas" ON public.saas_ideas;
CREATE POLICY "Users can manage own saas_ideas" ON public.saas_ideas
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage own saas_projects" ON public.saas_projects;
CREATE POLICY "Users can manage own saas_projects" ON public.saas_projects
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage own saas_tasks" ON public.saas_tasks;
CREATE POLICY "Users can manage own saas_tasks" ON public.saas_tasks
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage own drakkar_deals" ON public.drakkar_deals;
CREATE POLICY "Users can manage own drakkar_deals" ON public.drakkar_deals
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage own drakkar_commissions" ON public.drakkar_commissions;
CREATE POLICY "Users can manage own drakkar_commissions" ON public.drakkar_commissions
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage own financial_settings" ON public.financial_settings;
CREATE POLICY "Users can manage own financial_settings" ON public.financial_settings
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage own financial_transactions" ON public.financial_transactions;
CREATE POLICY "Users can manage own financial_transactions" ON public.financial_transactions
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage own ged_documents" ON public.ged_documents;
CREATE POLICY "Users can manage own ged_documents" ON public.ged_documents
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage own drakkar_deal_contacts" ON public.drakkar_deal_contacts;
CREATE POLICY "Users can manage own drakkar_deal_contacts" ON public.drakkar_deal_contacts
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============================================
-- 4.1 STORAGE BUCKET PARA GED (ged-documents)
-- ============================================

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('ged-documents', 'ged-documents', false, 52428800)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Users can upload own ged-documents" ON storage.objects;
CREATE POLICY "Users can upload own ged-documents" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'ged-documents'
        AND (storage.foldername(name))[1] = (select auth.uid())::text
    );

DROP POLICY IF EXISTS "Users can view own ged-documents" ON storage.objects;
CREATE POLICY "Users can view own ged-documents" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'ged-documents'
        AND (storage.foldername(name))[1] = (select auth.uid())::text
    );

DROP POLICY IF EXISTS "Users can update own ged-documents" ON storage.objects;
CREATE POLICY "Users can update own ged-documents" ON storage.objects
    FOR UPDATE TO authenticated
    USING (
        bucket_id = 'ged-documents'
        AND (storage.foldername(name))[1] = (select auth.uid())::text
    )
    WITH CHECK (
        bucket_id = 'ged-documents'
        AND (storage.foldername(name))[1] = (select auth.uid())::text
    );

DROP POLICY IF EXISTS "Users can delete own ged-documents" ON storage.objects;
CREATE POLICY "Users can delete own ged-documents" ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'ged-documents'
        AND (storage.foldername(name))[1] = (select auth.uid())::text
    );

-- ============================================
-- 5. CONFIGURAÇÕES DE AUTENTICAÇÃO (MANUAL)
-- ============================================

-- IMPORTANTE: Execute estes passos MANUALMENTE no painel do Supabase:
-- 1. Authentication > Providers > Email: DESATIVE "Enable Email Signup"
-- 2. Authentication > Users > Add User: Crie seu usuário manualmente
--    (Email e senha definidos por você)

-- ============================================
-- 6. VERIFICAÇÃO PÓS-EXECUÇÃO
-- ============================================

-- Verificar se RLS está ativo em todas as tabelas:
-- SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename IN (
--     'saas_ideas', 'saas_projects', 'saas_tasks',
--     'drakkar_deals', 'drakkar_commissions',
--     'financial_settings', 'financial_transactions',
--     'ged_documents', 'drakkar_deal_contacts'
-- );

-- Verificar políticas:
-- SELECT * FROM pg_policies WHERE schemaname = 'public';