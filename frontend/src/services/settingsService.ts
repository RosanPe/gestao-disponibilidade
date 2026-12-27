import { isSupabaseConfigured, supabase } from './supabaseClient';
import { isSafeHttpUrl } from '@/lib/sharepointLink';

export const SHAREPOINT_BASE_URL_KEY = 'sharepoint_base_url';
const DEMO_STORAGE_KEY = 'gestao-disp-sp-base-url';

function safeGetLocalStorage(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
      return window.localStorage.getItem(key);
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function safeSetLocalStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // ignore storage errors
  }
}

function safeRemoveLocalStorage(key: string): void {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

function getEnvBaseUrl(): string {
  return (import.meta.env.VITE_SHAREPOINT_BASE_URL ?? '').trim().replace(/\/+$/, '');
}

function parseSettingUrl(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim().replace(/\/+$/, '');
  if (raw && typeof raw === 'object' && typeof (raw as { url?: unknown }).url === 'string') {
    return String((raw as { url: string }).url).trim().replace(/\/+$/, '');
  }
  return '';
}

export function validateSharePointBaseUrl(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  if (!cleaned) return '';

  const lower = cleaned.toLowerCase();
  if (lower.includes('powerplatform.com') || lower.includes('sig=')) {
    throw new Error('Não informe URLs de gatilho do Power Automate nem parâmetros sig= neste campo.');
  }

  if (!isSafeHttpUrl(cleaned) || !lower.startsWith('https://')) {
    throw new Error('Informe uma URL HTTPS válida (ex.: https://suaempresa.sharepoint.com/sites/Disponibilidades).');
  }

  return cleaned;
}

export async function getSharePointBaseUrl(): Promise<string> {
  const envFallback = getEnvBaseUrl();

  if (!isSupabaseConfigured || !supabase) {
    const saved = safeGetLocalStorage(DEMO_STORAGE_KEY);
    return (saved ?? envFallback).trim().replace(/\/+$/, '');
  }

  try {
    const { data, error } = await supabase
      .from('system_settings')
      .select('value')
      .eq('key', SHAREPOINT_BASE_URL_KEY)
      .maybeSingle();

    if (error || !data) {
      return envFallback;
    }

    const fromDb = parseSettingUrl(data.value);
    return fromDb || envFallback;
  } catch {
    return envFallback;
  }
}

export async function saveSharePointBaseUrl(rawUrl: string): Promise<string> {
  const cleaned = validateSharePointBaseUrl(rawUrl);

  if (!isSupabaseConfigured || !supabase) {
    if (cleaned) {
      safeSetLocalStorage(DEMO_STORAGE_KEY, cleaned);
    } else {
      safeRemoveLocalStorage(DEMO_STORAGE_KEY);
    }
    return cleaned;
  }

  const { error } = await supabase.from('system_settings').upsert(
    {
      key: SHAREPOINT_BASE_URL_KEY,
      value: { url: cleaned },
      description: 'URL base do site SharePoint usada para montar links diretos de PDFs e imagens.',
    },
    { onConflict: 'key' },
  );

  if (error) {
    throw new Error(error.message);
  }

  return cleaned;
}
