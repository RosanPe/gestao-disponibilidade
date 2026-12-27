import { useEffect, useState } from 'react';
import {
  BadgeDollarSign,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  History,
  Image as ImageIcon,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  checkFinancialLinks,
  getValidationHistory,
  validateAvailability,
  type FinancialLinkCheck,
} from '@/services/availabilityService';
import { useAuth } from '@/auth/AuthContext';
import { resolveSharePointLinks } from '@/lib/sharepointLink';
import { cn, formatCurrency, formatDateBR, formatDateTimeBR } from '@/lib/utils';
import {
  canDeleteAvailability,
  canValidateAvailability,
  type Disponibilidade,
  type ValidacaoRecord,
  type ValidationAction,
} from '@/types/domain';
import { DeleteAvailabilityDialog } from './DeleteAvailabilityDialog';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Input, Label, Textarea } from '@/components/ui/form-controls';

interface DisponibilidadeActionModalProps {
  item: Disponibilidade | null;
  sharepointBaseUrl: string;
  onClose: () => void;
  onUpdated: (updatedStatus?: string) => void;
  onDeleted: () => void;
}

export function DisponibilidadeActionModal({
  item,
  sharepointBaseUrl,
  onClose,
  onUpdated,
  onDeleted,
}: DisponibilidadeActionModalProps) {
  const { user } = useAuth();
  const [selectedAction, setSelectedAction] = useState<ValidationAction | null>(null);
  const [valorAprovado, setValorAprovado] = useState('');
  const [parecer, setParecer] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const [links, setLinks] = useState<FinancialLinkCheck | null>(null);
  const [validacoes, setValidacoes] = useState<ValidacaoRecord[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    if (!item) return;
    setSelectedAction(null);
    setValorAprovado(
      item.valor_aprovado !== null ? String(item.valor_aprovado.toFixed(2)) : String(item.valor_solicitado.toFixed(2)),
    );
    setParecer('');
    setActionMsg(null);
    setActionErr(null);
    setDeleteOpen(false);

    let active = true;
    void Promise.all([
      checkFinancialLinks(item.sharepoint_item_id),
      getValidationHistory(item.sharepoint_item_id),
    ])
      .then(([fl, vals]) => {
        if (!active) return;
        setLinks(fl);
        setValidacoes(vals);
      })
      .catch(() => {
        // não bloqueia abertura do card em caso de erro de consulta auxiliar
      });

    return () => {
      active = false;
    };
  }, [item]);

  useEffect(() => {
    if (!item || deleteOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, deleteOpen, onClose]);

  if (!item) return null;

  const allowValidateFull = user ? canValidateAvailability(user.role) : false;
  const allowPay = user ? allowValidateFull || user.role === 'FINANCEIRO' : false;
  const allowDelete = user ? canDeleteAvailability(user.role) : false;

  const sharepointFiles = resolveSharePointLinks(item, sharepointBaseUrl);

  const handleSelectAction = (action: ValidationAction) => {
    setSelectedAction(action);
    setActionErr(null);
    setActionMsg(null);
    if (action === 'Aprovar' || action === 'Marcar como Paga') {
      setValorAprovado(
        item.valor_aprovado !== null ? item.valor_aprovado.toFixed(2) : item.valor_solicitado.toFixed(2),
      );
    }
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedAction) return;
    const cleanParecer = parecer.trim();
    if (cleanParecer.length < 5) {
      setActionErr('Informe um parecer ou observação com pelo menos 5 caracteres.');
      return;
    }

    setActionErr(null);
    setActionMsg(null);
    setSubmitting(true);
    try {
      const parsedValor =
        (selectedAction === 'Aprovar' || selectedAction === 'Marcar como Paga') && valorAprovado.trim()
          ? Number(valorAprovado.replace(',', '.'))
          : undefined;

      const nextStatus = await validateAvailability({
        sharepointItemId: item.sharepoint_item_id,
        acao: selectedAction,
        parecer: cleanParecer,
        valorAprovado: parsedValor !== undefined && !Number.isNaN(parsedValor) ? parsedValor : undefined,
        actorEmail: user.email,
        actorRole: user.role,
      });

      setActionMsg(`Ação "${selectedAction}" registrada com sucesso. Novo status: ${nextStatus}.`);
      setSelectedAction(null);
      setParecer('');

      const vals = await getValidationHistory(item.sharepoint_item_id);
      setValidacoes(vals);
      onUpdated(nextStatus);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Erro ao registrar decisão.');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmButtonVariant =
    selectedAction === 'Reprovar'
      ? 'destructive'
      : selectedAction === 'Aprovar'
        ? 'success'
        : 'default';

  const renderFileIcon = (kind: string) => {
    if (kind === 'image') return <ImageIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    if (kind === 'folder') return <FolderOpen className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    return <FileText className="h-4 w-4 text-brand-700 dark:text-blue-400 shrink-0" />;
  };

  const renderKindLabel = (kind: string) => {
    if (kind === 'pdf') return 'PDF';
    if (kind === 'image') return 'Imagem';
    if (kind === 'folder') return 'Pasta SharePoint';
    return 'Arquivo';
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] dark:bg-slate-950/75"
          onClick={onClose}
          aria-hidden
        />

        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="disp-card-title"
          className="relative z-10 flex w-full max-w-2xl max-h-[92vh] flex-col rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        >
          {/* Cabeçalho */}
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 shrink-0 dark:border-slate-800">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="disp-card-title"
                  className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100"
                >
                  {item.protocolo}
                </h2>
                <StatusBadge status={item.status} />
                {links?.blocked && (
                  <Badge variant="red" className="gap-1">
                    <ShieldAlert className="h-3 w-3" />
                    Vínculo financeiro
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {item.empresa} • Regional {item.regional} • Obra{' '}
                <span className="font-mono">{item.obra}</span> • ID #{item.sharepoint_item_id}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar card"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Corpo rolável */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {/* Resumo numérico */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Solicitante
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100" title={item.solicitante}>
                  {item.solicitante}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Data
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {formatDateBR(item.data_inicio)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Solicitado
                </p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                  {formatCurrency(item.valor_solicitado)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Aprovado
                </p>
                <p className="mt-0.5 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  {item.valor_aprovado !== null ? formatCurrency(item.valor_aprovado) : '—'}
                </p>
              </div>
            </div>

            {/* Descritivo / Justificativa */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Descritivo / Justificativa
              </p>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200">
                {item.justificativa}
              </div>
            </div>

            {/* Links diretos para imagem/PDF no SharePoint com ícone de olhinho */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Anexos / Comprovantes (SharePoint)
                </p>
                {sharepointFiles.length > 0 && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Clique no olhinho para abrir direto no SharePoint
                  </span>
                )}
              </div>

              {sharepointFiles.length > 0 ? (
                <div className="space-y-2">
                  {sharepointFiles.map((file) => (
                    <div
                      key={file.url}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800/60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {renderFileIcon(file.kind)}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {file.nome}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {renderKindLabel(file.kind)} • abertura direta em nova aba
                          </p>
                        </div>
                      </div>
                      <a
                        href={file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Abrir ${file.nome} no SharePoint`}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                      >
                        <Eye className="h-4 w-4" />
                        Ver no SharePoint
                        <ExternalLink className="h-3 w-3 opacity-80" />
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
                  <p>
                    Nenhum link direto HTTPS vinculado ainda. Caminho registrado:{' '}
                    <code className="font-mono text-slate-800 dark:text-slate-200">
                      {item.caminho_pasta || 'não informado'}
                    </code>
                    .
                  </p>
                </div>
              )}
            </div>

            {/* Ações rápidas: Aprovar / Reprovar / Pagar */}
            <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Decisão / Ação rápida
              </p>

              {actionMsg && <Alert variant="success">{actionMsg}</Alert>}
              {actionErr && <Alert variant="danger">{actionErr}</Alert>}

              {!allowPay ? (
                <Alert variant="info">
                  Seu perfil (<strong>{user?.role}</strong>) possui acesso somente leitura para esta disponibilidade.
                </Alert>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {allowValidateFull && (
                      <Button
                        type="button"
                        variant={selectedAction === 'Aprovar' ? 'success' : 'outline'}
                        size="sm"
                        onClick={() => handleSelectAction('Aprovar')}
                        className={cn(
                          selectedAction !== 'Aprovar' &&
                            'border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/50',
                        )}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Aprovar
                      </Button>
                    )}

                    {allowValidateFull && (
                      <Button
                        type="button"
                        variant={selectedAction === 'Reprovar' ? 'destructive' : 'outline'}
                        size="sm"
                        onClick={() => handleSelectAction('Reprovar')}
                        className={cn(
                          selectedAction !== 'Reprovar' &&
                            'border-red-300 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/50',
                        )}
                      >
                        <XCircle className="h-4 w-4" />
                        Reprovar
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant={selectedAction === 'Marcar como Paga' ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => handleSelectAction('Marcar como Paga')}
                      className={cn(
                        selectedAction !== 'Marcar como Paga' &&
                          'border-blue-300 text-brand-700 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-400 dark:hover:bg-blue-950/50',
                      )}
                    >
                      <BadgeDollarSign className="h-4 w-4" />
                      Pagar
                    </Button>

                    {allowValidateFull && item.status !== 'Pendente' && (
                      <Button
                        type="button"
                        variant={selectedAction === 'Retornar para Pendente' ? 'secondary' : 'ghost'}
                        size="sm"
                        onClick={() => handleSelectAction('Retornar para Pendente')}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Voltar para Pendente
                      </Button>
                    )}
                  </div>

                  {selectedAction && (
                    <form
                      onSubmit={handleConfirmAction}
                      className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Confirmar: {selectedAction}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAction(null);
                            setActionErr(null);
                          }}
                          className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                        >
                          Cancelar
                        </button>
                      </div>

                      {(selectedAction === 'Aprovar' ||
                        (selectedAction === 'Marcar como Paga' && item.valor_aprovado === null)) && (
                        <div className="space-y-1">
                          <Label htmlFor="modal-valor-aprovado">Valor aprovado (R$)</Label>
                          <Input
                            id="modal-valor-aprovado"
                            value={valorAprovado}
                            onChange={(e) => setValorAprovado(e.target.value)}
                            placeholder={item.valor_solicitado.toFixed(2)}
                          />
                        </div>
                      )}

                      <div className="space-y-1">
                        <Label htmlFor="modal-parecer">Parecer / observação *</Label>
                        <Textarea
                          id="modal-parecer"
                          className="min-h-[76px]"
                          placeholder="Descreva o motivo da decisão (mínimo 5 caracteres)…"
                          value={parecer}
                          onChange={(e) => setParecer(e.target.value)}
                        />
                      </div>

                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedAction(null);
                            setActionErr(null);
                          }}
                        >
                          Cancelar
                        </Button>
                        <Button
                          type="submit"
                          variant={confirmButtonVariant}
                          size="sm"
                          disabled={submitting}
                        >
                          {submitting ? 'Registrando…' : `Confirmar ${selectedAction}`}
                        </Button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>

            {/* Histórico compacto de pareceres */}
            {validacoes.length > 0 && (
              <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <History className="h-3.5 w-3.5" />
                  Histórico de pareceres ({validacoes.length})
                </p>
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {validacoes.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {v.acao}: {v.status_anterior} → {v.status_novo}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {formatDateTimeBR(v.created_at)}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-700 dark:text-slate-300">{v.parecer}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{v.actor_email}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Rodapé */}
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 shrink-0 bg-slate-50/70 rounded-b-xl dark:border-slate-800 dark:bg-slate-900/90">
            <div>
              {allowDelete && (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Excluir
                </Button>
              )}
            </div>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Fechar
            </Button>
          </div>
        </div>
      </div>

      <DeleteAvailabilityDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        sharepointItemId={item.sharepoint_item_id}
        protocolo={item.protocolo}
        links={links}
        onDeleted={() => {
          setDeleteOpen(false);
          onDeleted();
        }}
      />
    </>
  );
}
