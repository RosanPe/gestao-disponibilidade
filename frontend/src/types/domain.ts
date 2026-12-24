export type AppRole = 'ADMIN' | 'GESTOR' | 'ANALISTA' | 'FINANCEIRO' | 'CONSULTA';

export type AvailabilityStatus =
  | 'Pendente'
  | 'Em análise'
  | 'Aprovada'
  | 'Reprovada'
  | 'Complementação solicitada'
  | 'Cancelada';

export interface Disponibilidade {
  id: string;
  sharepoint_item_id: string;
  protocolo: string;
  solicitante: string;
  empresa: string;
  contrato: string;
  obra_codigo?: string;
  data_inicio: string; // YYYY-MM-DD
  data_fim: string; // YYYY-MM-DD
  valor_solicitado: number;
  valor_aprovado: number | null;
  justificativa: string;
  status: AvailabilityStatus;
  caminho_pasta: string;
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

export interface DocumentItem {
  fileId: string;
  fileName: string;
  contentType: string;
  fileSize: number;
  fileExtension: string;
  caminhoArquivo: string;
}

export interface DocumentContentResponse {
  sucesso: boolean;
  mode: 'base64' | 'sharepoint_url';
  fileName: string;
  contentType: string;
  contentBase64?: string;
  sharepointUrl?: string;
  isDemo?: boolean;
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
  obra_codigo?: string;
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
  acao: 'Aprovar' | 'Reprovar' | 'Solicitar complementação' | 'Iniciar análise';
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

export interface SubmitAvailabilityPayload {
  solicitante: string;
  empresa: string;
  contrato: string;
  dataInicio: string;
  dataFim: string;
  valorSolicitado: string; // Ex.: "1500.00"
  justificativa: string;
  arquivos: Array<{
    nome: string;
    contentType: string;
    tamanho: number;
    conteudoBase64: string;
  }>;
  website?: string; // honeypot
}

export interface SubmitAvailabilityResult {
  sucesso: boolean;
  sharepointItemId: string;
  protocolo: string;
  status: AvailabilityStatus;
  caminhoPasta: string;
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
