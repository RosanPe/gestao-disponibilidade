import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, ArrowLeft, LayoutDashboard } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatCurrency, formatDateBR } from '@/lib/utils';
import type { SubmitAvailabilityResult } from '@/types/domain';

interface ConfirmationState {
  result?: SubmitAvailabilityResult;
  solicitante?: string;
  empresa?: string;
  regional?: string;
  obra?: string;
  valorSolicitado?: string;
  dataSolicitacao?: string;
  arquivosSelecionados?: string[];
}

export function ConfirmacaoPage() {
  const { state } = useLocation() as { state: ConfirmationState | null };

  if (!state?.result) {
    return (
      <Card>
        <CardContent className="space-y-4 py-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Nenhuma confirmação recente encontrada nesta sessão.
          </p>
          <Link to="/solicitar">
            <Button>Ir para o Formulário</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const { result } = state;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {result.isDemo ? (
        <Alert variant="warning" title="Envio simulado (MODO DEMONSTRAÇÃO)">
          Nenhuma gravação real foi efetuada no SharePoint ou no Supabase. O protocolo abaixo existe apenas em
          memória nesta sessão de protótipo.
        </Alert>
      ) : result.espelhoPendente ? (
        <Alert variant="warning" title="Registro recebido — sincronização em andamento">
          {result.mensagem}
        </Alert>
      ) : (
        <Alert variant="success" title="Disponibilidade registrada com sucesso">
          Sua solicitação foi recebida e encaminhada para validação administrativa.
        </Alert>
      )}

      <Card>
        <CardHeader className="items-center text-center">
          <CheckCircle2 className="h-12 w-12 text-emerald-600 dark:text-emerald-400 mb-2" />
          <CardTitle className="text-xl">Protocolo de Confirmação</CardTitle>
          <p className="mt-1 rounded-lg bg-slate-100 px-4 py-2 font-mono text-lg font-bold text-slate-900 dark:bg-slate-800 dark:text-slate-100">
            {result.protocolo}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-800/50">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">ID SharePoint</dt>
              <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                {result.sharepointItemId}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Status inicial</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{result.status}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Solicitante</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{state.solicitante}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Empresa</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{state.empresa}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Regional</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{state.regional}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Obra</dt>
              <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">{state.obra}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Data da solicitação</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">
                {formatDateBR(state.dataSolicitacao ?? '')}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Valor solicitado</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">
                {formatCurrency(Number(state.valorSolicitado ?? 0))}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Link to="/solicitar">
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" />
                Nova solicitação
              </Button>
            </Link>
            <Link to="/gestao">
              <Button variant="secondary">
                <LayoutDashboard className="h-4 w-4" />
                Ver na Gestão
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
