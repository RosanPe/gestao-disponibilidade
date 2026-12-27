import { isSupabaseConfigured, supabase } from './supabaseClient';
import {
  DEMO_AUDIT_LOGS,
  DEMO_DISPONIBILIDADES,
  DEMO_LOTE_ITENS,
  DEMO_PAGAMENTOS,
  DEMO_VALIDACOES,
} from './demoData';
import type {
  AppRole,
  AuditLogEntry,
  AvailabilityStatus,
  Disponibilidade,
  SubmitAvailabilityPayload,
  SubmitAvailabilityResult,
  ValidacaoRecord,
  ValidationAction,
} from '@/types/domain';
import { canDeleteAvailability } from '@/types/domain';

// Estado em memória para modo DEMONSTRAÇÃO (não persiste arquivos nem simula gravação real)
const demoItems: Disponibilidade[] = [...DEMO_DISPONIBILIDADES];
const demoValidacoes: ValidacaoRecord[] = [...DEMO_VALIDACOES];
const demoAuditLogs: AuditLogEntry[] = [...DEMO_AUDIT_LOGS];

export interface ListAvailabilityFilters {
  search?: string;
  empresa?: string;
  regional?: string;
  obra?: string;
  status?: string;
  solicitante?: string;
  dataInicio?: string;
  dataFim?: string;
  page?: number;
  pageSize?: number;
}

export interface FinancialLinkCheck {
  hasLote: boolean;
  hasPayment: boolean;
  lotes: string[];
  pagamentos: string[];
  blocked: boolean;
  reason?: string;
}

export async function checkFinancialLinks(sharepointItemId: string): Promise<FinancialLinkCheck> {
  if (!isSupabaseConfigured || !supabase) {
    const linkedLotes = DEMO_LOTE_ITENS.filter((l) => l.sharepoint_item_id === sharepointItemId);
    const linkedPayments = DEMO_PAGAMENTOS.filter(
      (p) => p.sharepoint_item_id === sharepointItemId && p.status !== 'Cancelado',
    );
    const blocked = linkedLotes.length > 0 || linkedPayments.length > 0;
    return {
      hasLote: linkedLotes.length > 0,
      hasPayment: linkedPayments.length > 0,
      lotes: linkedLotes.map((l) => l.lote_codigo),
      pagamentos: linkedPayments.map((p) => p.referencia_bancaria),
      blocked,
      reason: blocked
        ? 'Exclusão física bloqueada: esta disponibilidade possui vínculo com lote financeiro ou pagamento ativo. Utilize cancelamento/arquivamento.'
        : undefined,
    };
  }

  const [{ data: lotes }, { data: pagamentos }] = await Promise.all([
    supabase.from('lote_itens').select('lote_id, lotes(codigo)').eq('sharepoint_item_id', sharepointItemId),
    supabase
      .from('pagamentos')
      .select('referencia_bancaria, status')
      .eq('sharepoint_item_id', sharepointItemId)
      .neq('status', 'Cancelado'),
  ]);

  const loteCodes = (lotes ?? [])
    .map((row) => (row as { lotes?: { codigo?: string } | null }).lotes?.codigo)
    .filter((code): code is string => Boolean(code));
  const payRefs = (pagamentos ?? []).map((p) => String(p.referencia_bancaria ?? 'PAG'));
  const blocked = (lotes?.length ?? 0) > 0 || (pagamentos?.length ?? 0) > 0;

  return {
    hasLote: (lotes?.length ?? 0) > 0,
    hasPayment: (pagamentos?.length ?? 0) > 0,
    lotes: loteCodes,
    pagamentos: payRefs,
    blocked,
    reason: blocked
      ? 'Exclusão física bloqueada: esta disponibilidade possui vínculo com lote financeiro ou pagamento ativo. Utilize cancelamento/arquivamento.'
      : undefined,
  };
}

export function evaluateDeletePermission(role: AppRole, links: FinancialLinkCheck): {
  allowed: boolean;
  reason?: string;
} {
  if (!canDeleteAvailability(role)) {
    return {
      allowed: false,
      reason: 'Apenas usuários com perfil ADMIN ou GESTOR podem excluir disponibilidades.',
    };
  }
  if (links.blocked) {
    return {
      allowed: false,
      reason: links.reason,
    };
  }
  return { allowed: true };
}

export async function submitAvailability(
  payload: SubmitAvailabilityPayload,
): Promise<SubmitAvailabilityResult> {
  if (!isSupabaseConfigured || !supabase) {
    // Modo DEMONSTRAÇÃO: nunca simula que houve gravação real no SharePoint/Supabase
    const nextId = String(Math.max(15, ...demoItems.map((i) => Number(i.sharepoint_item_id) || 0)) + 1);
    const protocolo = `DEMO-2026-${nextId.padStart(6, '0')}`;
    const caminhoPasta = `/Documentos/Disponibilidade/${nextId}`;
    const demoBase = 'https://energisa.sharepoint.com/sites/Disponibilidades';
    const arquivosLinks = payload.arquivos.map((arq) => ({
      nome: arq.nome,
      url: `${demoBase}${caminhoPasta}/${encodeURIComponent(arq.nome)}`,
    }));
    const linkArquivo = arquivosLinks[0]?.url ?? `${demoBase}${caminhoPasta}`;
    const now = new Date().toISOString();

    const newItem: Disponibilidade = {
      id: `demo-disp-${nextId}`,
      sharepoint_item_id: nextId,
      protocolo,
      solicitante: payload.solicitante,
      empresa: payload.empresa,
      regional: payload.regional,
      obra: payload.obra,
      data_inicio: payload.dataSolicitacao,
      data_fim: payload.dataSolicitacao,
      valor_solicitado: Number(payload.valorSolicitado),
      valor_aprovado: null,
      justificativa: payload.justificativa,
      status: 'Pendente',
      caminho_pasta: caminhoPasta,
      link_arquivo: linkArquivo,
      arquivos_links: arquivosLinks,
      source_created_at: now,
      created_at: now,
      updated_at: now,
      sync_status: 'synced',
    };

    demoItems.unshift(newItem);
    demoAuditLogs.unshift({
      id: `aud-demo-${Date.now()}`,
      actor_email: 'portal-publico (demo)',
      actor_role: 'PUBLICO',
      action: 'CREATE_AVAILABILITY_DEMO',
      entity_type: 'disponibilidade',
      sharepoint_item_id: nextId,
      protocolo,
      metadata: {
        empresa: payload.empresa,
        regional: payload.regional,
        obra: payload.obra,
        valorSolicitado: payload.valorSolicitado,
        quantidadeArquivos: payload.arquivos.length,
      },
      created_at: now,
    });

    return {
      sucesso: true,
      sharepointItemId: nextId,
      protocolo,
      status: 'Pendente',
      caminhoPasta,
      linkArquivo,
      arquivosLinks,
      dataCriacao: now,
      isDemo: true,
      mensagem:
        'Modo DEMONSTRAÇÃO ativo: nenhuma gravação real foi enviada ao SharePoint ou ao Supabase.',
    };
  }

  const { data, error } = await supabase.functions.invoke<SubmitAvailabilityResult>('submit-availability', {
    body: payload,
  });

  if (error) {
    // Tenta extrair mensagem JSON real retornada pela Edge Function
    const errorWithContext = error as { message?: string; context?: Response };
    if (errorWithContext.context && typeof errorWithContext.context.json === 'function') {
      try {
        const body = (await errorWithContext.context.json()) as { erro?: string; message?: string };
        if (body.erro || body.message) {
          throw new Error(body.erro ?? body.message);
        }
      } catch (inner) {
        if (inner instanceof Error && inner.message !== error.message) {
          throw inner;
        }
      }
    }

    const msg = error.message ?? 'Falha ao enviar disponibilidade para o servidor.';
    if (msg.includes('Failed to send a request to the Edge Function')) {
      throw new Error(
        'A Edge Function "submit-availability" ainda não está acessível no Supabase. Publique a função no painel do Supabase (Edge Functions) com "Enforce JWT Verification" desativado e confira se o secret POWER_AUTOMATE_CREATE_URL está definido.',
      );
    }
    throw new Error(msg);
  }

  if (!data) {
    throw new Error('Falha ao enviar disponibilidade para o servidor.');
  }
  return { ...data, isDemo: false };
}

export async function listAvailabilities(filters: ListAvailabilityFilters = {}): Promise<{
  items: Disponibilidade[];
  total: number;
  isDemo: boolean;
}> {
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 10;

  if (!isSupabaseConfigured || !supabase) {
    const search = filters.search?.trim().toLowerCase() ?? '';
    const filtered = demoItems.filter((item) => {
      if (item.deleted_at) return false;
      if (filters.empresa && item.empresa !== filters.empresa) return false;
      if (filters.regional && item.regional !== filters.regional) return false;
      if (filters.obra && !item.obra.includes(filters.obra.trim())) return false;
      if (filters.status && item.status !== filters.status) return false;
      if (filters.solicitante && !item.solicitante.toLowerCase().includes(filters.solicitante.toLowerCase())) {
        return false;
      }
      if (filters.dataInicio && item.data_inicio < filters.dataInicio) return false;
      if (filters.dataFim && item.data_fim > filters.dataFim) return false;
      if (search) {
        const haystack = `${item.protocolo} ${item.solicitante} ${item.empresa} ${item.regional} ${item.obra} ${item.justificativa}`.toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      isDemo: true,
    };
  }

  let query = supabase
    .from('disponibilidades_mirror')
    .select('*', { count: 'exact' })
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (filters.empresa) query = query.eq('empresa', filters.empresa);
  if (filters.regional) query = query.eq('regional', filters.regional);
  if (filters.obra) query = query.ilike('obra', `%${filters.obra.trim()}%`);
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.dataInicio) query = query.gte('data_inicio', filters.dataInicio);
  if (filters.dataFim) query = query.lte('data_fim', filters.dataFim);
  if (filters.solicitante) query = query.ilike('solicitante', `%${filters.solicitante}%`);
  if (filters.search) {
    const escaped = filters.search.replace(/[%,()]/g, '');
    query = query.or(
      `protocolo.ilike.%${escaped}%,solicitante.ilike.%${escaped}%,empresa.ilike.%${escaped}%,regional.ilike.%${escaped}%,obra.ilike.%${escaped}%,justificativa.ilike.%${escaped}%`,
    );
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return {
    items: (data ?? []) as Disponibilidade[],
    total: count ?? 0,
    isDemo: false,
  };
}

export async function getAllActiveAvailabilities(): Promise<Disponibilidade[]> {
  if (!isSupabaseConfigured || !supabase) {
    return demoItems.filter((i) => !i.deleted_at);
  }
  const { data, error } = await supabase
    .from('disponibilidades_mirror')
    .select('*')
    .is('deleted_at', null)
    .order('data_inicio', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Disponibilidade[];
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function getAvailabilityById(idOrSpId: string): Promise<Disponibilidade | null> {
  if (!isSupabaseConfigured || !supabase) {
    return (
      demoItems.find(
        (item) => (item.id === idOrSpId || item.sharepoint_item_id === idOrSpId) && !item.deleted_at,
      ) ?? null
    );
  }

  const baseQuery = supabase.from('disponibilidades_mirror').select('*').is('deleted_at', null);
  const { data, error } = isUuid(idOrSpId)
    ? await baseQuery.eq('id', idOrSpId).maybeSingle()
    : await baseQuery.eq('sharepoint_item_id', idOrSpId).maybeSingle();

  if (error) throw new Error(error.message);
  return data as Disponibilidade | null;
}

export async function getValidationHistory(sharepointItemId: string): Promise<ValidacaoRecord[]> {
  if (!isSupabaseConfigured || !supabase) {
    return demoValidacoes.filter((v) => v.sharepoint_item_id === sharepointItemId);
  }
  const { data, error } = await supabase
    .from('validacoes')
    .select('*, profiles:validated_by(email)')
    .eq('sharepoint_item_id', sharepointItemId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: String(row.id),
    sharepoint_item_id: String(row.sharepoint_item_id),
    acao: row.acao as ValidationAction,
    status_anterior: row.status_anterior as AvailabilityStatus,
    status_novo: row.status_novo as AvailabilityStatus,
    valor_aprovado: row.valor_aprovado === null ? null : Number(row.valor_aprovado),
    parecer: String(row.parecer ?? ''),
    actor_email: (row as { profiles?: { email?: string } | null }).profiles?.email ?? 'usuário corporativo',
    created_at: String(row.created_at),
  }));
}

export async function getAuditLogs(sharepointItemId?: string): Promise<AuditLogEntry[]> {
  if (!isSupabaseConfigured || !supabase) {
    return sharepointItemId
      ? demoAuditLogs.filter((l) => l.sharepoint_item_id === sharepointItemId)
      : [...demoAuditLogs];
  }

  let query = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200);
  if (sharepointItemId) {
    query = query.eq('sharepoint_item_id', sharepointItemId);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as AuditLogEntry[];
}

export async function validateAvailability(params: {
  sharepointItemId: string;
  acao: ValidationAction;
  parecer: string;
  valorAprovado?: number;
  actorEmail: string;
  actorRole: AppRole;
}): Promise<AvailabilityStatus> {
  const mapStatus: Record<ValidationAction, AvailabilityStatus> = {
    Aprovar: 'Aprovada',
    Reprovar: 'Reprovada',
    'Marcar como Paga': 'Paga',
    'Retornar para Pendente': 'Pendente',
  };
  const nextStatus = mapStatus[params.acao];

  if (!isSupabaseConfigured || !supabase) {
    const item = demoItems.find((i) => i.sharepoint_item_id === params.sharepointItemId && !i.deleted_at);
    if (!item) throw new Error('Disponibilidade não encontrada.');
    const previousStatus = item.status;
    item.status = nextStatus;
    if (params.acao === 'Aprovar') {
      item.valor_aprovado = params.valorAprovado ?? item.valor_solicitado;
    } else if (params.acao === 'Marcar como Paga') {
      item.valor_aprovado = item.valor_aprovado ?? params.valorAprovado ?? item.valor_solicitado;
    } else {
      item.valor_aprovado = null;
    }
    item.updated_at = new Date().toISOString();

    demoValidacoes.unshift({
      id: `val-demo-${Date.now()}`,
      sharepoint_item_id: item.sharepoint_item_id,
      acao: params.acao,
      status_anterior: previousStatus,
      status_novo: nextStatus,
      valor_aprovado: item.valor_aprovado,
      parecer: params.parecer,
      actor_email: params.actorEmail,
      created_at: item.updated_at,
    });
    demoAuditLogs.unshift({
      id: `aud-demo-${Date.now()}`,
      actor_email: params.actorEmail,
      actor_role: params.actorRole,
      action: 'VALIDATE_AVAILABILITY_DEMO',
      entity_type: 'disponibilidade',
      sharepoint_item_id: item.sharepoint_item_id,
      protocolo: item.protocolo,
      reason: params.parecer,
      metadata: { statusAnterior: previousStatus, statusNovo: nextStatus },
      created_at: item.updated_at,
    });
    return nextStatus;
  }

  const { data, error } = await supabase.functions.invoke<{ status: AvailabilityStatus }>('update-availability', {
    body: {
      sharepointItemId: params.sharepointItemId,
      acao: params.acao,
      parecer: params.parecer,
      valorAprovado: params.valorAprovado,
    },
  });
  if (error) {
    const err = error as { message?: string; context?: Response };
    if (err.context && typeof err.context.json === 'function') {
      try {
        const body = (await err.context.json()) as { erro?: string; message?: string };
        if (body.erro || body.message) throw new Error(body.erro ?? body.message);
      } catch (inner) {
        if (inner instanceof Error && inner.message !== error.message) throw inner;
      }
    }
    if (error.message?.includes('Failed to send a request to the Edge Function')) {
      throw new Error('A Edge Function "update-availability" ainda não foi publicada no Supabase.');
    }
    throw new Error(error.message ?? 'Erro ao registrar validação.');
  }
  if (!data) throw new Error('Erro ao registrar validação.');
  return data.status;
}

export async function deleteAvailability(params: {
  sharepointItemId: string;
  justificativa: string;
  actorEmail: string;
  actorRole: AppRole;
}): Promise<void> {
  const links = await checkFinancialLinks(params.sharepointItemId);
  const check = evaluateDeletePermission(params.actorRole, links);
  if (!check.allowed) {
    throw new Error(check.reason ?? 'Exclusão não permitida.');
  }

  if (!isSupabaseConfigured || !supabase) {
    const item = demoItems.find((i) => i.sharepoint_item_id === params.sharepointItemId && !i.deleted_at);
    if (!item) throw new Error('Registro não encontrado.');
    const now = new Date().toISOString();
    item.deleted_at = now;
    item.deletion_reason = params.justificativa;
    demoAuditLogs.unshift({
      id: `aud-del-${Date.now()}`,
      actor_email: params.actorEmail,
      actor_role: params.actorRole,
      action: 'DELETE_AVAILABILITY_DEMO',
      entity_type: 'disponibilidade',
      sharepoint_item_id: item.sharepoint_item_id,
      protocolo: item.protocolo,
      reason: params.justificativa,
      metadata: { softDelete: true, auditoriaPreservada: true },
      created_at: now,
    });
    return;
  }

  const { error } = await supabase.functions.invoke('delete-availability', {
    body: {
      sharepointItemId: params.sharepointItemId,
      justificativa: params.justificativa,
    },
  });
  if (error) {
    const err = error as { message?: string; context?: Response };
    if (err.context && typeof err.context.json === 'function') {
      try {
        const body = (await err.context.json()) as { erro?: string; message?: string };
        if (body.erro || body.message) throw new Error(body.erro ?? body.message);
      } catch (inner) {
        if (inner instanceof Error && inner.message !== error.message) throw inner;
      }
    }
    if (error.message?.includes('Failed to send a request to the Edge Function')) {
      throw new Error(
        'A Edge Function "delete-availability" ainda não foi publicada no Supabase (ou POWER_AUTOMATE_DELETE_URL não foi configurado).',
      );
    }
    throw new Error(error.message);
  }
}
