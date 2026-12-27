import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CheckCircle2, FileText, History, Info, Trash2, ShieldAlert } from 'lucide-react';
import {
  checkFinancialLinks,
  getAuditLogs,
  getAvailabilityById,
  getValidationHistory,
  validateAvailability,
  type FinancialLinkCheck,
} from '@/services/availabilityService';
import { validationSchema, type ValidationFormValues } from '@/schemas/availabilitySchema';
import { useAuth } from '@/auth/AuthContext';
import {
  canDeleteAvailability,
  canValidateAvailability,
  type AuditLogEntry,
  type Disponibilidade,
  type ValidacaoRecord,
} from '@/types/domain';
import { DocumentViewerPanel } from '@/features/documentos/DocumentViewerPanel';
import { DeleteAvailabilityDialog } from '@/features/disponibilidades/DeleteAvailabilityDialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Input, Label, Select, Textarea } from '@/components/ui/form-controls';
import { formatCurrency, formatDateBR, formatDateTimeBR } from '@/lib/utils';

type TabKey = 'geral' | 'documentos' | 'validacao' | 'historico';

export function DisponibilidadeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [item, setItem] = useState<Disponibilidade | null>(null);
  const [tab, setTab] = useState<TabKey>('geral');
  const [links, setLinks] = useState<FinancialLinkCheck | null>(null);
  const [validacoes, setValidacoes] = useState<ValidacaoRecord[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ValidationFormValues>({
    resolver: zodResolver(validationSchema),
    defaultValues: { acao: 'Aprovar', valorAprovado: '', parecer: '' },
  });

  const selectedAction = watch('acao');

  const loadAll = async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const record = await getAvailabilityById(id);
      setItem(record);
      if (record) {
        const [fl, vals, audit] = await Promise.all([
          checkFinancialLinks(record.sharepoint_item_id),
          getValidationHistory(record.sharepoint_item_id),
          getAuditLogs(record.sharepoint_item_id),
        ]);
        setLinks(fl);
        setValidacoes(vals);
        setLogs(audit);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar disponibilidade.');
      setItem(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const onValidate = async (values: ValidationFormValues) => {
    if (!item || !user) return;
    setActionMsg(null);
    setActionErr(null);
    try {
      const parsedValor =
        (values.acao === 'Aprovar' || values.acao === 'Marcar como Paga') && values.valorAprovado
          ? Number(values.valorAprovado.replace(',', '.'))
          : undefined;

      await validateAvailability({
        sharepointItemId: item.sharepoint_item_id,
        acao: values.acao,
        parecer: values.parecer,
        valorAprovado: parsedValor && !Number.isNaN(parsedValor) ? parsedValor : undefined,
        actorEmail: user.email,
        actorRole: user.role,
      });
      setActionMsg(`Validação registrada com sucesso (${values.acao}).`);
      reset({ acao: user.role === 'FINANCEIRO' ? 'Marcar como Paga' : 'Aprovar', valorAprovado: '', parecer: '' });
      await loadAll();
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Erro ao registrar validação.');
    }
  };

  if (loading) {
    return <p className="text-sm text-slate-500">Carregando disponibilidade…</p>;
  }

  if (!item) {
    return (
      <div className="space-y-4">
        {loadError ? (
          <Alert variant="danger" title="Erro ao carregar disponibilidade">
            {loadError}
          </Alert>
        ) : (
          <Alert variant="warning">Disponibilidade não encontrada ou marcada como excluída.</Alert>
        )}
        <Link to="/gestao/disponibilidades">
          <Button variant="outline">Voltar para listagem</Button>
        </Link>
      </div>
    );
  }

  const allowDelete = user ? canDeleteAvailability(user.role) : false;
  const allowValidate = user ? canValidateAvailability(user.role) || user.role === 'FINANCEIRO' : false;
  const isFinanceOnly = user?.role === 'FINANCEIRO';

  const tabs: Array<{ key: TabKey; label: string; icon: React.ElementType }> = [
    { key: 'geral', label: 'Dados gerais', icon: Info },
    { key: 'documentos', label: 'Documentos', icon: FileText },
    { key: 'validacao', label: 'Validação', icon: CheckCircle2 },
    { key: 'historico', label: 'Histórico', icon: History },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/gestao/disponibilidades"
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para listagem
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold font-mono text-slate-900">{item.protocolo}</h1>
            <StatusBadge status={item.status} />
            {links?.blocked && (
              <Badge variant="red" className="gap-1">
                <ShieldAlert className="h-3 w-3" />
                Vínculo financeiro ativo
              </Badge>
            )}
          </div>
          <p className="text-sm text-slate-500">
            {item.empresa} • Regional {item.regional} • Obra <span className="font-mono">{item.obra}</span>
          </p>
        </div>

        <Button
          variant="destructive"
          size="sm"
          disabled={!allowDelete}
          title={!allowDelete ? 'Apenas ADMIN e GESTOR podem excluir' : undefined}
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2 className="h-4 w-4" />
          Excluir
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
              tab === t.key
                ? 'border-brand-700 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'geral' && (
        <Card>
          <CardHeader>
            <CardTitle>Metadados do Registro Espelhado</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">ID SharePoint</dt>
                <dd className="font-mono font-semibold text-slate-900">{item.sharepoint_item_id}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Solicitante</dt>
                <dd className="font-medium text-slate-900">{item.solicitante}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Empresa</dt>
                <dd className="font-medium text-slate-900">{item.empresa}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Regional</dt>
                <dd className="font-medium text-slate-900">{item.regional}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Obra</dt>
                <dd className="font-mono font-semibold text-slate-900">{item.obra}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Pasta no SharePoint</dt>
                <dd className="font-mono text-xs text-slate-800">{item.caminho_pasta}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Data da solicitação</dt>
                <dd className="font-medium text-slate-900">{formatDateBR(item.data_inicio)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Sincronização</dt>
                <dd className="font-medium text-slate-900">{item.sync_status}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Valor solicitado</dt>
                <dd className="text-base font-bold text-slate-900">
                  {formatCurrency(item.valor_solicitado)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Valor aprovado</dt>
                <dd className="text-base font-bold text-emerald-700">
                  {item.valor_aprovado !== null ? formatCurrency(item.valor_aprovado) : 'Pendente'}
                </dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-xs text-slate-500">Justificativa</dt>
                <dd className="mt-1 rounded-lg bg-slate-50 border border-slate-200 p-3 text-slate-800">
                  {item.justificativa}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      )}

      {tab === 'documentos' && (
        <Card>
          <CardHeader>
            <CardTitle>Documentos no SharePoint</CardTitle>
          </CardHeader>
          <CardContent>
            <DocumentViewerPanel
              sharepointItemId={item.sharepoint_item_id}
              caminhoPasta={item.caminho_pasta}
            />
          </CardContent>
        </Card>
      )}

      {tab === 'validacao' && (
        <div className="space-y-4">
          {actionMsg && <Alert variant="success">{actionMsg}</Alert>}
          {actionErr && <Alert variant="danger">{actionErr}</Alert>}

          <Card>
            <CardHeader>
              <CardTitle>Registrar Parecer de Validação</CardTitle>
            </CardHeader>
            <CardContent>
              {!allowValidate ? (
                <Alert variant="warning">
                  Seu perfil ({user?.role}) não possui permissão para alterar o status desta disponibilidade.
                </Alert>
              ) : (
                <form onSubmit={handleSubmit(onValidate)} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="val-acao">Ação</Label>
                      <Select id="val-acao" {...register('acao')}>
                        {!isFinanceOnly && <option value="Aprovar">Aprovar</option>}
                        {!isFinanceOnly && <option value="Reprovar">Reprovar</option>}
                        <option value="Marcar como Paga">Marcar como Paga</option>
                        {!isFinanceOnly && <option value="Retornar para Pendente">Retornar para Pendente</option>}
                      </Select>
                    </div>

                    {selectedAction === 'Aprovar' && (
                      <div className="space-y-1.5">
                        <Label htmlFor="val-valor">Valor aprovado (R$ — opcional)</Label>
                        <Input
                          id="val-valor"
                          placeholder={item.valor_solicitado.toFixed(2)}
                          {...register('valorAprovado')}
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="val-parecer">Parecer técnico *</Label>
                    <Textarea
                      id="val-parecer"
                      placeholder="Justifique a decisão adotada…"
                      {...register('parecer')}
                    />
                    {errors.parecer && <p className="text-xs text-red-600">{errors.parecer.message}</p>}
                  </div>

                  <Alert variant="info">
                    A aprovação não significa pagamento realizado. O status <strong>Paga</strong> deve ser aplicado
                    somente após confirmação financeira.
                  </Alert>

                  <div className="flex justify-end">
                    <Button type="submit" disabled={isSubmitting}>
                      Registrar Validação
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pareceres Registrados</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {validacoes.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhuma validação registrada ainda.</p>
              ) : (
                validacoes.map((v) => (
                  <div key={v.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {v.acao}: {v.status_anterior} → {v.status_novo}
                      </span>
                      <span className="text-xs text-slate-500">{formatDateTimeBR(v.created_at)}</span>
                    </div>
                    <p className="mt-1 text-slate-700">{v.parecer}</p>
                    <p className="mt-1 text-xs text-slate-500">Por {v.actor_email}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'historico' && (
        <Card>
          <CardHeader>
            <CardTitle>Trilha de Auditoria</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {logs.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum evento registrado para este item.</p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-brand-700">{log.action}</span>
                    <span className="text-xs text-slate-500">{formatDateTimeBR(log.created_at)}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {log.actor_email} ({log.actor_role})
                  </p>
                  {log.reason && <p className="mt-1 text-slate-800">{log.reason}</p>}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      <DeleteAvailabilityDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        sharepointItemId={item.sharepoint_item_id}
        protocolo={item.protocolo}
        links={links}
        onDeleted={() => navigate('/gestao/disponibilidades')}
      />
    </div>
  );
}
