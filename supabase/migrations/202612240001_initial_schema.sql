-- =============================================================================
-- Migration Inicial — Plataforma de Gestão de Disponibilidades
-- Regra arquitetural: Supabase é banco espelho (apenas metadados textuais) e
-- controles operacionais/financeiros. Documentos permanecem no SharePoint.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Tipos e Funções Auxiliares
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM (
      'ADMIN',
      'GESTOR',
      'ANALISTA',
      'FINANCEIRO',
      'CONSULTA'
    );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Controle de Acesso, Perfis e Usuários Autorizados (@energisa.com.br)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.authorized_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  default_role public.app_role NOT NULL DEFAULT 'CONSULTA',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  invited_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT authorized_users_domain_chk CHECK (lower(email) LIKE '%@energisa.com.br')
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  department TEXT,
  entra_oid TEXT UNIQUE, -- Preparação futura para Microsoft Entra ID
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT profiles_domain_chk CHECK (lower(email) LIKE '%@energisa.com.br')
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  assigned_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, role)
);

CREATE OR REPLACE FUNCTION public.is_active_corporate_user(target_uid UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = target_uid
      AND p.active = TRUE
      AND lower(p.email) LIKE '%@energisa.com.br'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_role(required_role public.app_role, target_uid UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id
    WHERE p.id = target_uid
      AND p.active = TRUE
      AND lower(p.email) LIKE '%@energisa.com.br'
      AND ur.role = required_role
  );
$$;

-- -----------------------------------------------------------------------------
-- 3. Tabela Principal Espelhada: disponibilidades_mirror
-- Nunca armazenar arquivos, PDFs, imagens ou Base64 nesta tabela.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.disponibilidades_mirror (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sharepoint_item_id TEXT NOT NULL UNIQUE,
  protocolo TEXT UNIQUE,
  solicitante TEXT NOT NULL,
  empresa TEXT NOT NULL,
  regional TEXT NOT NULL,
  obra TEXT NOT NULL,
  data_inicio DATE NOT NULL,
  data_fim DATE NOT NULL,
  valor_solicitado NUMERIC(14, 2) NOT NULL DEFAULT 0,
  valor_aprovado NUMERIC(14, 2),
  justificativa TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pendente',
  caminho_pasta TEXT NOT NULL,
  source_created_at TIMESTAMPTZ,
  source_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sync_status TEXT NOT NULL DEFAULT 'synced',
  sync_error TEXT,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES public.profiles(id),
  deletion_reason TEXT,
  CONSTRAINT disponibilidades_empresa_chk CHECK (
    empresa IN ('(RE) ENERGISA', 'SOLLUZ', 'RENASCER', 'MEGASUL', 'B.TOBACE')
  ),
  CONSTRAINT disponibilidades_regional_chk CHECK (
    regional IN ('Oeste', 'Leste', 'Norte', 'Sul', 'Centro')
  ),
  CONSTRAINT disponibilidades_obra_chk CHECK (obra ~ '^[0-9]+$'),
  CONSTRAINT disponibilidades_datas_chk CHECK (data_fim >= data_inicio),
  CONSTRAINT disponibilidades_valor_chk CHECK (valor_solicitado >= 0),
  CONSTRAINT disponibilidades_valor_aprovado_chk CHECK (valor_aprovado IS NULL OR valor_aprovado >= 0),
  CONSTRAINT disponibilidades_status_chk CHECK (
    status IN ('Pendente', 'Aprovada', 'Reprovada', 'Paga')
  ),
  CONSTRAINT disponibilidades_sync_status_chk CHECK (sync_status IN ('synced', 'pending', 'error'))
);

CREATE INDEX IF NOT EXISTS idx_disp_sharepoint_item_id ON public.disponibilidades_mirror (sharepoint_item_id);
CREATE INDEX IF NOT EXISTS idx_disp_protocolo ON public.disponibilidades_mirror (protocolo);
CREATE INDEX IF NOT EXISTS idx_disp_empresa ON public.disponibilidades_mirror (empresa);
CREATE INDEX IF NOT EXISTS idx_disp_regional ON public.disponibilidades_mirror (regional);
CREATE INDEX IF NOT EXISTS idx_disp_obra ON public.disponibilidades_mirror (obra);
CREATE INDEX IF NOT EXISTS idx_disp_status ON public.disponibilidades_mirror (status);
CREATE INDEX IF NOT EXISTS idx_disp_datas ON public.disponibilidades_mirror (data_inicio, data_fim);
CREATE INDEX IF NOT EXISTS idx_disp_deleted_at ON public.disponibilidades_mirror (deleted_at);

-- -----------------------------------------------------------------------------
-- 4. Tabelas Operacionais e Financeiras Complementares
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.obras (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  centro_custo TEXT NOT NULL,
  municipio TEXT,
  responsavel TEXT,
  ativa BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.lotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo TEXT NOT NULL UNIQUE,
  descricao TEXT NOT NULL,
  competencia TEXT NOT NULL, -- Ex.: 2026-12
  status TEXT NOT NULL DEFAULT 'Rascunho',
  valor_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT lotes_status_chk CHECK (status IN ('Rascunho', 'Em aprovação', 'Aprovado', 'Fechado', 'Cancelado'))
);

CREATE TABLE IF NOT EXISTS public.lote_itens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lote_id UUID NOT NULL REFERENCES public.lotes(id) ON DELETE RESTRICT,
  sharepoint_item_id TEXT NOT NULL,
  protocolo TEXT,
  valor_incluido NUMERIC(14, 2) NOT NULL,
  observacao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (lote_id, sharepoint_item_id),
  CONSTRAINT lote_itens_valor_chk CHECK (valor_incluido > 0)
);

CREATE INDEX IF NOT EXISTS idx_lote_itens_sp_id ON public.lote_itens (sharepoint_item_id);

CREATE TABLE IF NOT EXISTS public.rateios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lote_item_id UUID NOT NULL REFERENCES public.lote_itens(id) ON DELETE CASCADE,
  obra_id UUID NOT NULL REFERENCES public.obras(id) ON DELETE RESTRICT,
  percentual NUMERIC(5, 2) NOT NULL,
  valor_rateado NUMERIC(14, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (lote_item_id, obra_id),
  CONSTRAINT rateios_percentual_chk CHECK (percentual > 0 AND percentual <= 100),
  CONSTRAINT rateios_valor_chk CHECK (valor_rateado >= 0)
);

CREATE TABLE IF NOT EXISTS public.pagamentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lote_id UUID REFERENCES public.lotes(id) ON DELETE RESTRICT,
  sharepoint_item_id TEXT NOT NULL,
  protocolo TEXT,
  valor_pago NUMERIC(14, 2) NOT NULL,
  data_pagamento DATE NOT NULL,
  referencia_bancaria TEXT,
  status TEXT NOT NULL DEFAULT 'Agendado',
  idempotency_key TEXT NOT NULL UNIQUE, -- Previne duplicidade de pagamentos
  registered_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT pagamentos_valor_chk CHECK (valor_pago > 0),
  CONSTRAINT pagamentos_status_chk CHECK (status IN ('Agendado', 'Processando', 'Pago', 'Estornado', 'Cancelado'))
);

CREATE INDEX IF NOT EXISTS idx_pagamentos_sp_id ON public.pagamentos (sharepoint_item_id);

CREATE TABLE IF NOT EXISTS public.validacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disponibilidade_id UUID REFERENCES public.disponibilidades_mirror(id) ON DELETE SET NULL,
  sharepoint_item_id TEXT NOT NULL,
  acao TEXT NOT NULL,
  status_anterior TEXT,
  status_novo TEXT NOT NULL,
  valor_aprovado NUMERIC(14, 2),
  parecer TEXT NOT NULL,
  validated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT validacoes_acao_chk CHECK (
    acao IN ('Aprovar', 'Reprovar', 'Marcar como Paga', 'Retornar para Pendente')
  )
);

CREATE INDEX IF NOT EXISTS idx_validacoes_sp_id ON public.validacoes (sharepoint_item_id);

-- -----------------------------------------------------------------------------
-- 5. Auditoria Imutável, Logs de Integração e Configurações
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  actor_email TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  sharepoint_item_id TEXT,
  protocolo TEXT,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb, -- Nunca incluir Base64 ou segredos
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_sp_id ON public.audit_logs (sharepoint_item_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS public.integration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_name TEXT NOT NULL,
  operation TEXT NOT NULL,
  request_id TEXT,
  sharepoint_item_id TEXT,
  http_status INTEGER,
  success BOOLEAN NOT NULL,
  error_message TEXT,
  duration_ms INTEGER,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb, -- Sanitizado: sem URLs com sig nem Base64
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integration_logs_flow ON public.integration_logs (flow_name, created_at DESC);

CREATE TABLE IF NOT EXISTS public.system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT,
  updated_by UUID REFERENCES public.profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 6. Triggers de updated_at
-- -----------------------------------------------------------------------------
CREATE TRIGGER trg_authorized_users_updated_at BEFORE UPDATE ON public.authorized_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_disponibilidades_updated_at BEFORE UPDATE ON public.disponibilidades_mirror
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_obras_updated_at BEFORE UPDATE ON public.obras
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_lotes_updated_at BEFORE UPDATE ON public.lotes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_pagamentos_updated_at BEFORE UPDATE ON public.pagamentos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_system_settings_updated_at BEFORE UPDATE ON public.system_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. Row Level Security (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.authorized_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disponibilidades_mirror ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.obras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lote_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rateios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pagamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.validacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- authorized_users: apenas ADMIN gerencia; GESTOR pode consultar
CREATE POLICY "authorized_users_read" ON public.authorized_users
  FOR SELECT USING (public.has_role('ADMIN') OR public.has_role('GESTOR'));
CREATE POLICY "authorized_users_admin_write" ON public.authorized_users
  FOR ALL USING (public.has_role('ADMIN')) WITH CHECK (public.has_role('ADMIN'));

-- profiles & user_roles
CREATE POLICY "profiles_read_own_or_admin" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_active_corporate_user());
CREATE POLICY "profiles_admin_update" ON public.profiles
  FOR UPDATE USING (public.has_role('ADMIN')) WITH CHECK (public.has_role('ADMIN'));

CREATE POLICY "user_roles_read" ON public.user_roles
  FOR SELECT USING (user_id = auth.uid() OR public.has_role('ADMIN') OR public.has_role('GESTOR'));
CREATE POLICY "user_roles_admin_write" ON public.user_roles
  FOR ALL USING (public.has_role('ADMIN')) WITH CHECK (public.has_role('ADMIN'));

-- disponibilidades_mirror: leitura para usuários corporativos ativos; mutação via Edge Functions (service_role)
CREATE POLICY "disp_read_corporate" ON public.disponibilidades_mirror
  FOR SELECT USING (public.is_active_corporate_user());

-- obras, lotes, lote_itens, rateios, pagamentos
CREATE POLICY "obras_read_corporate" ON public.obras
  FOR SELECT USING (public.is_active_corporate_user());
CREATE POLICY "obras_write_authorized" ON public.obras
  FOR ALL USING (public.has_role('ADMIN') OR public.has_role('GESTOR') OR public.has_role('FINANCEIRO'))
  WITH CHECK (public.has_role('ADMIN') OR public.has_role('GESTOR') OR public.has_role('FINANCEIRO'));

CREATE POLICY "lotes_read_corporate" ON public.lotes
  FOR SELECT USING (public.is_active_corporate_user());
CREATE POLICY "lotes_write_finance" ON public.lotes
  FOR ALL USING (public.has_role('ADMIN') OR public.has_role('GESTOR') OR public.has_role('FINANCEIRO'))
  WITH CHECK (public.has_role('ADMIN') OR public.has_role('GESTOR') OR public.has_role('FINANCEIRO'));

CREATE POLICY "lote_itens_read_corporate" ON public.lote_itens
  FOR SELECT USING (public.is_active_corporate_user());
CREATE POLICY "lote_itens_write_finance" ON public.lote_itens
  FOR ALL USING (public.has_role('ADMIN') OR public.has_role('GESTOR') OR public.has_role('FINANCEIRO'))
  WITH CHECK (public.has_role('ADMIN') OR public.has_role('GESTOR') OR public.has_role('FINANCEIRO'));

CREATE POLICY "rateios_read_corporate" ON public.rateios
  FOR SELECT USING (public.is_active_corporate_user());
CREATE POLICY "rateios_write_finance" ON public.rateios
  FOR ALL USING (public.has_role('ADMIN') OR public.has_role('GESTOR') OR public.has_role('FINANCEIRO'))
  WITH CHECK (public.has_role('ADMIN') OR public.has_role('GESTOR') OR public.has_role('FINANCEIRO'));

CREATE POLICY "pagamentos_read_corporate" ON public.pagamentos
  FOR SELECT USING (public.is_active_corporate_user());
CREATE POLICY "pagamentos_write_finance" ON public.pagamentos
  FOR ALL USING (public.has_role('ADMIN') OR public.has_role('FINANCEIRO'))
  WITH CHECK (public.has_role('ADMIN') OR public.has_role('FINANCEIRO'));

-- validacoes: leitura corporativa; inserção por ANALISTA, GESTOR ou ADMIN (via Edge Function preferencialmente)
CREATE POLICY "validacoes_read_corporate" ON public.validacoes
  FOR SELECT USING (public.is_active_corporate_user());

-- audit_logs: leitura para ADMIN/GESTOR/ANALISTA/FINANCEIRO; IMUTÁVEL (sem UPDATE/DELETE)
CREATE POLICY "audit_logs_read_privileged" ON public.audit_logs
  FOR SELECT USING (
    public.has_role('ADMIN')
    OR public.has_role('GESTOR')
    OR public.has_role('FINANCEIRO')
    OR public.has_role('ANALISTA')
  );

-- integration_logs: apenas ADMIN e GESTOR
CREATE POLICY "integration_logs_read_admin" ON public.integration_logs
  FOR SELECT USING (public.has_role('ADMIN') OR public.has_role('GESTOR'));

-- system_settings
CREATE POLICY "system_settings_read_corporate" ON public.system_settings
  FOR SELECT USING (public.is_active_corporate_user());
CREATE POLICY "system_settings_admin_write" ON public.system_settings
  FOR ALL USING (public.has_role('ADMIN')) WITH CHECK (public.has_role('ADMIN'));

-- Bloqueio defensivo explícito contra exclusão/alteração em audit_logs via trigger
CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs é imutável e não pode ser alterado ou excluído.';
END;
$$;

CREATE TRIGGER trg_audit_logs_immutable_update
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();
