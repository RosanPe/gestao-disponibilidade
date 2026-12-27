-- =============================================================================
-- Migration 03 — Reconciliação idempotente de schema e auth corporativa
-- Segura para rodar em bancos já criados (versão antiga com `contrato` ou
-- versão nova com `obra` e `regional`). Exige que a migration 0001 (tabelas
-- base) já exista.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Reconciliar colunas de public.disponibilidades_mirror
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  -- Se existir coluna antiga `contrato` e ainda não existir `obra`, renomeia
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'disponibilidades_mirror' AND column_name = 'contrato'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'disponibilidades_mirror' AND column_name = 'obra'
  ) THEN
    ALTER TABLE public.disponibilidades_mirror RENAME COLUMN contrato TO obra;
  END IF;

  -- Garante coluna `obra`
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'disponibilidades_mirror' AND column_name = 'obra'
  ) THEN
    ALTER TABLE public.disponibilidades_mirror ADD COLUMN obra TEXT;
  END IF;

  -- Garante coluna `regional`
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'disponibilidades_mirror' AND column_name = 'regional'
  ) THEN
    ALTER TABLE public.disponibilidades_mirror ADD COLUMN regional TEXT;
  END IF;
END $$;

-- Normalizar registros existentes antes de aplicar NOT NULL e CHECK
UPDATE public.disponibilidades_mirror
SET obra = '000000000'
WHERE obra IS NULL OR obra !~ '^[0-9]+$';

UPDATE public.disponibilidades_mirror
SET regional = 'Centro'
WHERE regional IS NULL OR regional NOT IN ('Oeste', 'Leste', 'Norte', 'Sul', 'Centro');

UPDATE public.disponibilidades_mirror
SET empresa = '(RE) ENERGISA'
WHERE empresa IS NULL OR empresa NOT IN ('(RE) ENERGISA', 'SOLLUZ', 'RENASCER', 'MEGASUL', 'B.TOBACE');

UPDATE public.disponibilidades_mirror
SET status = CASE
  WHEN status IN ('Em análise', 'Complementação solicitada') THEN 'Pendente'
  WHEN status = 'Cancelada' THEN 'Reprovada'
  WHEN status IN ('Pendente', 'Aprovada', 'Reprovada', 'Paga') THEN status
  ELSE 'Pendente'
END;

ALTER TABLE public.disponibilidades_mirror ALTER COLUMN obra SET NOT NULL;
ALTER TABLE public.disponibilidades_mirror ALTER COLUMN regional SET NOT NULL;

-- Recriar constraints de domínio de forma idempotente
ALTER TABLE public.disponibilidades_mirror DROP CONSTRAINT IF EXISTS disponibilidades_empresa_chk;
ALTER TABLE public.disponibilidades_mirror DROP CONSTRAINT IF EXISTS disponibilidades_regional_chk;
ALTER TABLE public.disponibilidades_mirror DROP CONSTRAINT IF EXISTS disponibilidades_obra_chk;
ALTER TABLE public.disponibilidades_mirror DROP CONSTRAINT IF EXISTS disponibilidades_status_chk;

ALTER TABLE public.disponibilidades_mirror
  ADD CONSTRAINT disponibilidades_empresa_chk CHECK (
    empresa IN ('(RE) ENERGISA', 'SOLLUZ', 'RENASCER', 'MEGASUL', 'B.TOBACE')
  ),
  ADD CONSTRAINT disponibilidades_regional_chk CHECK (
    regional IN ('Oeste', 'Leste', 'Norte', 'Sul', 'Centro')
  ),
  ADD CONSTRAINT disponibilidades_obra_chk CHECK (obra ~ '^[0-9]+$'),
  ADD CONSTRAINT disponibilidades_status_chk CHECK (
    status IN ('Pendente', 'Aprovada', 'Reprovada', 'Paga')
  );

-- Reconciliar índices
DROP INDEX IF EXISTS public.idx_disp_contrato;
CREATE INDEX IF NOT EXISTS idx_disp_regional ON public.disponibilidades_mirror (regional);
CREATE INDEX IF NOT EXISTS idx_disp_obra ON public.disponibilidades_mirror (obra);

-- -----------------------------------------------------------------------------
-- 2. Reconciliar ações permitidas em public.validacoes
-- -----------------------------------------------------------------------------
UPDATE public.validacoes
SET acao = CASE
  WHEN acao IN ('Iniciar análise', 'Solicitar complementação') THEN 'Retornar para Pendente'
  WHEN acao IN ('Aprovar', 'Reprovar', 'Marcar como Paga', 'Retornar para Pendente') THEN acao
  ELSE 'Retornar para Pendente'
END;

ALTER TABLE public.validacoes DROP CONSTRAINT IF EXISTS validacoes_acao_chk;
ALTER TABLE public.validacoes
  ADD CONSTRAINT validacoes_acao_chk CHECK (
    acao IN ('Aprovar', 'Reprovar', 'Marcar como Paga', 'Retornar para Pendente')
  );

-- -----------------------------------------------------------------------------
-- 3. Reconciliar auth corporativa automática (@energisa.com.br) e ADMIN inicial
-- -----------------------------------------------------------------------------
INSERT INTO public.authorized_users (email, full_name, default_role, active)
VALUES ('pedro.rosan@energisa.com.br', 'Pedro Rosan', 'ADMIN', TRUE)
ON CONFLICT (email) DO UPDATE
SET default_role = 'ADMIN',
    active = TRUE,
    updated_at = NOW();

CREATE OR REPLACE FUNCTION public.handle_new_corporate_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT;
  v_name TEXT;
  v_role public.app_role;
BEGIN
  v_email := lower(coalesce(NEW.email, ''));

  IF v_email = '' OR v_email NOT LIKE '%@energisa.com.br' THEN
    RAISE EXCEPTION 'Acesso restrito a e-mails corporativos @energisa.com.br.';
  END IF;

  SELECT au.full_name, au.default_role
    INTO v_name, v_role
  FROM public.authorized_users au
  WHERE lower(au.email) = v_email
    AND au.active = TRUE
  LIMIT 1;

  IF v_name IS NULL OR v_name = '' THEN
    v_name := coalesce(
      NEW.raw_user_meta_data ->> 'full_name',
      NEW.raw_user_meta_data ->> 'name',
      initcap(replace(split_part(v_email, '@', 1), '.', ' '))
    );
  END IF;

  IF v_role IS NULL THEN
    v_role := 'CONSULTA';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, entra_oid, active)
  VALUES (
    NEW.id,
    v_email,
    v_name,
    NEW.raw_user_meta_data ->> 'provider_id',
    TRUE
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      full_name = EXCLUDED.full_name,
      entra_oid = coalesce(EXCLUDED.entra_oid, public.profiles.entra_oid),
      active = TRUE,
      updated_at = NOW();

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, v_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_auth_user_created ON auth.users;

CREATE TRIGGER trg_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_corporate_user();

-- Backfill de usuários @energisa.com.br já existentes em auth.users
INSERT INTO public.profiles (id, email, full_name, active)
SELECT
  u.id,
  lower(u.email),
  coalesce(
    au.full_name,
    u.raw_user_meta_data ->> 'full_name',
    u.raw_user_meta_data ->> 'name',
    initcap(replace(split_part(lower(u.email), '@', 1), '.', ' '))
  ),
  TRUE
FROM auth.users u
LEFT JOIN public.authorized_users au ON lower(au.email) = lower(u.email)
WHERE lower(coalesce(u.email, '')) LIKE '%@energisa.com.br'
ON CONFLICT (id) DO UPDATE
SET active = TRUE,
    updated_at = NOW();

INSERT INTO public.user_roles (user_id, role)
SELECT
  u.id,
  coalesce(au.default_role, 'CONSULTA'::public.app_role)
FROM auth.users u
LEFT JOIN public.authorized_users au ON lower(au.email) = lower(u.email) AND au.active = TRUE
WHERE lower(coalesce(u.email, '')) LIKE '%@energisa.com.br'
ON CONFLICT (user_id, role) DO NOTHING;

-- Garante que pedro.rosan@energisa.com.br tenha papel ADMIN mesmo se já existia como CONSULTA
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'ADMIN'::public.app_role
FROM auth.users
WHERE lower(email) = 'pedro.rosan@energisa.com.br'
ON CONFLICT (user_id, role) DO NOTHING;
