-- =============================================================================
-- Migration 04 — Links diretos do SharePoint em disponibilidades_mirror
-- Armazena APENAS URLs textuais HTTPS (zero arquivos, binários ou Base64).
-- Idempotente e segura para executar em bancos já criados.
-- =============================================================================

ALTER TABLE public.disponibilidades_mirror
  ADD COLUMN IF NOT EXISTS link_arquivo TEXT,
  ADD COLUMN IF NOT EXISTS arquivos_links JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.disponibilidades_mirror
  DROP CONSTRAINT IF EXISTS disponibilidades_arquivos_links_array_chk;

ALTER TABLE public.disponibilidades_mirror
  ADD CONSTRAINT disponibilidades_arquivos_links_array_chk
  CHECK (jsonb_typeof(arquivos_links) = 'array');

COMMENT ON COLUMN public.disponibilidades_mirror.link_arquivo IS
  'URL HTTPS direta do arquivo principal (PDF/imagem) ou pasta no SharePoint.';

COMMENT ON COLUMN public.disponibilidades_mirror.arquivos_links IS
  'Lista JSON de objetos { "nome": string, "url": string } contendo apenas links diretos HTTPS do SharePoint (nunca Base64).';
