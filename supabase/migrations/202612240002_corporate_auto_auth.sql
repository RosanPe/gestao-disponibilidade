-- =============================================================================
-- Migration 02 — Auto-provisionamento corporativo restrito a @energisa.com.br
-- Permite login por e-mail OTP / Magic Link ou Microsoft (Azure OAuth) sem
-- cadastro manual prévio, bloqueando qualquer domínio externo no PostgreSQL.
-- =============================================================================

-- 1. Pré-autoriza o administrador inicial
INSERT INTO public.authorized_users (email, full_name, default_role, active)
VALUES ('pedro.rosan@energisa.com.br', 'Pedro Rosan', 'ADMIN', TRUE)
ON CONFLICT (email) DO UPDATE
SET default_role = 'ADMIN',
    active = TRUE,
    updated_at = NOW();

-- 2. Trigger de validação de domínio e provisionamento automático de perfil/papel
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

-- 3. Backfill idempotente para usuários @energisa.com.br já existentes em auth.users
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
