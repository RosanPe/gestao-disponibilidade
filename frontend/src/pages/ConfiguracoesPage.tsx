import { ShieldCheck, Workflow } from 'lucide-react';
import { getAuthorizedUsers } from '@/services/financeService';
import { isSupabaseConfigured } from '@/services/supabaseClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrapper, Td, Th, THead } from '@/components/ui/table';

const FLOWS = [
  {
    name: 'PA_DISPONIBILIDADE_REGISTRAR',
    secret: 'POWER_AUTOMATE_CREATE_URL',
    edgeFn: 'submit-availability',
    description: 'Cadastro na lista SharePoint, criação da pasta /Documentos/Disponibilidade/<id> e espelho UPSERT.',
    statusLabel: 'Fluxo validado — configurar secret no Supabase',
  },
  {
    name: 'PA_DISPONIBILIDADE_ARQUIVOS',
    secret: 'POWER_AUTOMATE_FILES_URL',
    edgeFn: 'get-availability-files / get-file-content',
    description: 'Operações listar_arquivos e obter_arquivo sob demanda nos detalhes (zero persistência de Base64).',
    statusLabel: 'Pendente de publicação',
  },
  {
    name: 'PA_DISPONIBILIDADE_EXCLUIR',
    secret: 'POWER_AUTOMATE_DELETE_URL',
    edgeFn: 'delete-availability',
    description: 'Exclusão idempotente acionada apenas pelo backend (ADMIN/GESTOR), com trava financeira e soft-delete.',
    statusLabel: 'Pendente de publicação',
  },
];

export function ConfiguracoesPage() {
  const users = getAuthorizedUsers();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Configurações e Usuários</h1>
        <p className="text-sm text-slate-500">
          Visão geral da integração dos três fluxos Power Automate e da lista de usuários corporativos autorizados.
        </p>
      </div>

      <Alert variant="warning" title="Segurança de Credenciais">
        Nenhuma URL de gatilho HTTP ou chave <code className="font-mono">sig=</code> é exposta no navegador. Todos os
        secrets ficam protegidos exclusivamente nas Supabase Edge Functions. Antes de produção, regenere a chave{' '}
        <code className="font-mono">sig</code> do Fluxo 01.
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Workflow className="h-5 w-5 text-brand-700" />
            Status da Arquitetura de Integração
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
            <span>Conexão Supabase (Auth + PostgreSQL + Edge Functions)</span>
            <Badge variant={isSupabaseConfigured ? 'green' : 'yellow'}>
              {isSupabaseConfigured ? 'Configurado' : 'Modo Demonstração'}
            </Badge>
          </div>

          {FLOWS.map((flow) => (
            <div key={flow.name} className="rounded-lg border border-slate-200 p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-sm font-semibold text-slate-900">{flow.name}</p>
                <Badge variant="blue">{flow.statusLabel}</Badge>
              </div>
              <p className="text-xs text-slate-600">{flow.description}</p>
              <p className="text-[11px] text-slate-500">
                Secret: <code className="font-mono">{flow.secret}</code> • Edge Function:{' '}
                <code className="font-mono">{flow.edgeFn}</code>
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            Usuários Autorizados (@energisa.com.br)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <TableWrapper>
            <Table>
              <THead>
                <tr>
                  <Th>Nome</Th>
                  <Th>E-mail</Th>
                  <Th>Perfil</Th>
                  <Th>Status</Th>
                </tr>
              </THead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <Td className="font-medium text-slate-900">{u.full_name}</Td>
                    <Td className="font-mono text-xs">{u.email}</Td>
                    <Td>
                      <Badge variant="blue">{u.default_role}</Badge>
                    </Td>
                    <Td>
                      <Badge variant={u.active ? 'green' : 'red'}>{u.active ? 'Ativo' : 'Inativo'}</Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableWrapper>
        </CardContent>
      </Card>
    </div>
  );
}
