import { isSupabaseConfigured, supabase } from './supabaseClient';
import { DEMO_USERS } from './demoData';
import type { AppRole, AuthorizedUser } from '@/types/domain';

const demoUsers: AuthorizedUser[] = [...DEMO_USERS];

async function extractError(error: unknown, fallback: string): Promise<string> {
  const err = error as { message?: string; context?: Response };
  if (err?.context && typeof err.context.json === 'function') {
    try {
      const body = (await err.context.json()) as { erro?: string; message?: string };
      if (body.erro || body.message) return body.erro ?? body.message!;
    } catch {
      // ignore
    }
  }
  const msg = err?.message ?? fallback;
  if (msg.includes('Failed to send a request to the Edge Function')) {
    return 'A Edge Function "manage-users" ainda não foi publicada no Supabase.';
  }
  return msg;
}

export async function listCorporateUsers(): Promise<{ users: AuthorizedUser[]; isDemo: boolean }> {
  if (!isSupabaseConfigured || !supabase) {
    return { users: [...demoUsers], isDemo: true };
  }

  const { data, error } = await supabase.functions.invoke<{ users: AuthorizedUser[] }>('manage-users', {
    body: { action: 'list' },
  });
  if (error) throw new Error(await extractError(error, 'Erro ao carregar usuários.'));
  return { users: data?.users ?? [], isDemo: false };
}

export async function upsertCorporateUser(params: {
  email: string;
  fullName: string;
  role: AppRole;
  active: boolean;
}): Promise<AuthorizedUser[]> {
  const normalizedEmail = params.email.trim().toLowerCase();
  if (!normalizedEmail.endsWith('@energisa.com.br')) {
    throw new Error('Permitido apenas e-mail corporativo @energisa.com.br.');
  }

  if (!isSupabaseConfigured || !supabase) {
    const idx = demoUsers.findIndex((u) => u.email.toLowerCase() === normalizedEmail);
    const record: AuthorizedUser = {
      id: idx >= 0 ? demoUsers[idx].id : `usr-demo-${Date.now()}`,
      email: normalizedEmail,
      full_name: params.fullName.trim() || normalizedEmail.split('@')[0],
      default_role: params.role,
      active: params.active,
    };
    if (idx >= 0) demoUsers[idx] = record;
    else demoUsers.unshift(record);
    return [...demoUsers];
  }

  const { data, error } = await supabase.functions.invoke<{ users: AuthorizedUser[] }>('manage-users', {
    body: {
      action: 'upsert',
      email: normalizedEmail,
      fullName: params.fullName.trim(),
      role: params.role,
      active: params.active,
    },
  });
  if (error) throw new Error(await extractError(error, 'Erro ao salvar usuário.'));
  return data?.users ?? [];
}
