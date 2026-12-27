export type AppRole = 'ADMIN' | 'GESTOR' | 'ANALISTA' | 'FINANCEIRO' | 'CONSULTA';

export const EMPRESAS_PERMITIDAS = [
  '(RE) ENERGISA',
  'SOLLUZ',
  'RENASCER',
  'MEGASUL',
  'B.TOBACE',
] as const;

export type EmpresaPermitida = (typeof EMPRESAS_PERMITIDAS)[number];

export const REGIONAIS_PERMITIDAS = ['Oeste', 'Leste', 'Norte', 'Sul', 'Centro'] as const;

export type RegionalPermitida = (typeof REGIONAIS_PERMITIDAS)[number];

export const AVAILABILITY_STATUSES = ['Pendente', 'Aprovada', 'Reprovada', 'Paga'] as const;

export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number];

export type ValidationAction =
  | 'Aprovar'
  | 'Reprovar'
  | 'Marcar como Paga'
  | 'Retornar para Pendente';

export const SETTINGS_ALLOWED_EMAIL = 'pedro.rosan@energisa.com.br';

export function canAccessSettings(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === SETTINGS_ALLOWED_EMAIL;
}

export interface SharePointFileLink {
  nome: string;
  url: string;
}

export interface Disponibilidade {
  id: string;
  sharepoint_item_id: string;
  protocolo: string;
  solicitante: string;
  empresa: EmpresaPermitida | string;
  regional: RegionalPermitida;
  obra: string;
  data_inicio: string; // YYYY-MM-DD
  data_fim: string; // YYYY-MM-DD
  valor_solicitado: number;
  valor_aprovado: number | null;
  justificativa: string;
  status: AvailabilityStatus;
  caminho_pasta: string;
  link_arquivo?: string | null;
  arquivos_links?: SharePointFileLink[] | null;
  source_created_at: string;
  source_updated_at?: string;
  created_at: string;
  updated_at: string;
  sync_status: 'synced' | 'pending' | 'error';
  sync_error?: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  deletion_reason?: string | null;
}

export interface Obra {
  id: string;
  codigo: string;
  nome: string;
  centro_custo: string;
  municipio: string;
  responsavel: string;
  ativa: boolean;
}

export interface Lote {
  id: string;
  codigo: string;
  descricao: string;
  competencia: string;
  status: 'Rascunho' | 'Em aprovação' | 'Aprovado' | 'Fechado' | 'Cancelado';
  valor_total: number;
  created_at: string;
}

export interface LoteItem {
  id: string;
  lote_id: string;
  lote_codigo: string;
  sharepoint_item_id: string;
  protocolo: string;
  valor_incluido: number;
  obra?: string;
}

export interface Pagamento {
  id: string;
  lote_codigo?: string;
  sharepoint_item_id: string;
  protocolo: string;
  valor_pago: number;
  data_pagamento: string;
  referencia_bancaria: string;
  status: 'Agendado' | 'Processando' | 'Pago' | 'Estornado' | 'Cancelado';
  idempotency_key: string;
}

export interface ValidacaoRecord {
  id: string;
  sharepoint_item_id: string;
  acao: ValidationAction;
  status_anterior: AvailabilityStatus;
  status_novo: AvailabilityStatus;
  valor_aprovado: number | null;
  parecer: string;
  actor_email: string;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  entity_type: string;
  sharepoint_item_id?: string;
  protocolo?: string;
  reason?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface AuthorizedUser {
  id: string;
  email: string;
  full_name: string;
  default_role: AppRole;
  active: boolean;
}

export interface Flow01FilePayload {
  nome: string;
  conteudoBase64: string;
}

export interface SubmitAvailabilityPayload {
  solicitante: string;
  empresa: EmpresaPermitida;
  regional: RegionalPermitida;
  obra: string;
  dataSolicitacao: string;
  valorSolicitado: string; // Ex.: "1500.00"
  justificativa: string;
  arquivos: Flow01FilePayload[];
  website?: string; // honeypot
}

export interface SubmitAvailabilityResult {
  sucesso: boolean;
  sharepointItemId: string;
  protocolo: string;
  status: AvailabilityStatus;
  caminhoPasta: string;
  linkArquivo?: string | null;
  arquivosLinks?: SharePointFileLink[];
  dataCriacao: string;
  isDemo: boolean;
  espelhoPendente?: boolean;
  mensagem?: string;
}

export interface AuthSessionUser {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  isDemo: boolean;
}

export function canDeleteAvailability(role: AppRole): boolean {
  return role === 'ADMIN' || role === 'GESTOR';
}

export function canValidateAvailability(role: AppRole): boolean {
  return role === 'ADMIN' || role === 'GESTOR' || role === 'ANALISTA';
}

export function canManageFinance(role: AppRole): boolean {
  return role === 'ADMIN' || role === 'GESTOR' || role === 'FINANCEIRO';
}

export function canManageUsers(role: AppRole): boolean {
  return role === 'ADMIN';
}
