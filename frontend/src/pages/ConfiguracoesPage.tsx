import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Link2, Loader2, RefreshCw, Save, ShieldCheck, UserPlus, Workflow } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { listCorporateUsers, upsertCorporateUser } from '@/services/usersService';
import { getSharePointBaseUrl, saveSharePointBaseUrl } from '@/services/settingsService';
import { isSupabaseConfigured } from '@/services/supabaseClient';
import {
  canAccessSettings,
  canManageUsers,
  SETTINGS_ALLOWED_EMAIL,
  type AppRole,
  type AuthorizedUser,
} from '@/types/domain';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/form-controls';
import { Table, TableWrapper, Td, Th, THead } from '@/components/ui/table';

const FLOWS = [
  {
    name: 'PA_DISPONIBILIDADE_REGISTRAR',
    secret: 'POWER_AUTOMATE_CREATE_URL',
    edgeFn: 'submit-availability',
    description:
      'Cadastro na lista SharePoint, criação da pasta, upload de anexos e espelho UPSERT (incluindo links diretos HTTPS quando retornados).',
    statusLabel: 'Fluxo 01 — Cadastro e links',
  },
  {
    name: 'PA_DISPONIBILIDADE_ARQUIVOS',
    secret: 'POWER_AUTOMATE_FILES_URL',
    edgeFn: 'get-availability-files / get-file-content',
    description:
      'Mantido no backend para compatibilidade. Na nova experiência, a visualização de PDFs/imagens usa link direto do SharePoint para abrir instantaneamente.',
    statusLabel: 'Fluxo 02 — Compatibilidade',
  },
  {
    name: 'PA_DISPONIBILIDADE_EXCLUIR',
    secret: 'POWER_AUTOMATE_DELETE_URL',
    edgeFn: 'delete-availability',
    description:
      'Exclusão idempotente acionada apenas pelo backend (ADMIN/GESTOR), com trava financeira e soft-delete.',
    statusLabel: 'Fluxo 03 — Exclusão protegida',
  },
];

const ROLES: AppRole[] = ['ADMIN', 'GESTOR', 'ANALISTA', 'FINANCEIRO', 'CONSULTA'];

export function ConfiguracoesPage() {
  const { user } = useAuth();
  const isOwner = canAccessSettings(user?.email);
  const isAdmin = user ? canManageUsers(user.role) : false;

  const [users, setUsers] = useState<AuthorizedUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<AppRole>('CONSULTA');
  const [active, setActive] = useState(true);

  const [spBaseUrl, setSpBaseUrl] = useState('');
  const [spLoading, setSpLoading] = useState(true);
  const [spSaving, setSpSaving] = useState(false);
  const [spMsg, setSpMsg] = useState<string | null>(null);
  const [spErr, setSpErr] = useState<string | null>(null);

  const loadUsers = async () => {
    setLoadingUsers(true);
    setUsersError(null);
    try {
      const res = await listCorporateUsers();
      setUsers(res.users);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Erro ao listar usuários.');
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (!isOwner) return;

    void getSharePointBaseUrl()
      .then((url) => setSpBaseUrl(url))
      .finally(() => setSpLoading(false));

    if (isAdmin) {
      void loadUsers();
    } else {
      setLoadingUsers(false);
    }
  }, [isOwner, isAdmin]);

  if (!isOwner) {
    return <Navigate to="/gestao" replace />;
  }

  const handleSaveSharePointBase = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpMsg(null);
    setSpErr(null);
    setSpSaving(true);
    try {
      const saved = await saveSharePointBaseUrl(spBaseUrl);
      setSpBaseUrl(saved);
      setSpMsg(
        saved
          ? 'URL base do SharePoint salva com sucesso. Os links diretos serão montados automaticamente para caminhos relativos.'
          : 'URL base do SharePoint removida.',
      );
    } catch (err) {
      setSpErr(err instanceof Error ? err.message : 'Erro ao salvar URL base do SharePoint.');
    } finally {
      setSpSaving(false);
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    setFormErr(null);
    setSaving(true);
    try {
      const updated = await upsertCorporateUser({ email, fullName, role, active });
      setUsers(updated);
      setFormMsg(`Permissão salva para ${email.trim().toLowerCase()} (${role}).`);
      setEmail('');
      setFullName('');
      setRole('CONSULTA');
      setActive(true);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Erro ao salvar usuário.');
    } finally {
      setSaving(false);
    }
  };

  const handleEditRow = (u: AuthorizedUser) => {
    setEmail(u.email);
    setFullName(u.full_name);
    setRole(u.default_role);
    setActive(u.active);
    setFormMsg(null);
    setFormErr(null);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Configurações e Usuários
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Acesso exclusivo para <span className="font-mono">{SETTINGS_ALLOWED_EMAIL}</span>. Gerenciamento de
          links diretos do SharePoint, arquitetura de fluxos e perfis corporativos.
        </p>
      </div>

      <Alert variant="warning" title="Segurança de Credenciais">
        Nenhuma URL de gatilho HTTP ou chave <code className="font-mono">sig=</code> é exposta no navegador. Todos os
        secrets ficam protegidos exclusivamente nas Supabase Edge Functions. Antes de liberar em produção, regenere a
        chave <code className="font-mono">sig</code> do Fluxo 01.
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-brand-700 dark:text-blue-400" />
            Link Direto do SharePoint
          </CardTitle>
          <CardDescription>
            Configure a URL base do site SharePoint para abrir PDFs e imagens instantaneamente quando o registro
            possuir apenas caminho relativo (ex.: <code className="font-mono">/Documentos/Disponibilidade/6</code>).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {spMsg && <Alert variant="success">{spMsg}</Alert>}
          {spErr && <Alert variant="danger">{spErr}</Alert>}

          <form onSubmit={handleSaveSharePointBase} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="cfg-sp-base">URL base do site SharePoint (HTTPS)</Label>
              <Input
                id="cfg-sp-base"
                type="url"
                disabled={spLoading || spSaving}
                placeholder="https://energisa.sharepoint.com/sites/Disponibilidades"
                value={spBaseUrl}
                onChange={(e) => setSpBaseUrl(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={spLoading || spSaving}>
              <Save className="h-4 w-4" />
              {spSaving ? 'Salvando…' : 'Salvar URL base'}
            </Button>
          </form>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
            <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Retorno opcional direto no Fluxo 01 (PA_DISPONIBILIDADE_REGISTRAR):
            </p>
            <p>
              Se o fluxo já devolver os campos <code className="font-mono">linkArquivo</code> (string HTTPS) e/ou{' '}
              <code className="font-mono">arquivosLinks</code> (array de{' '}
              <code className="font-mono">{'{ nome, url }'}</code>), a planilha e o card de ação abrirão cada
              arquivo diretamente no SharePoint sem depender de chamada extra.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Workflow className="h-5 w-5 text-brand-700 dark:text-blue-400" />
            Status da Arquitetura de Integração
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-900/60">
            <span>Conexão Supabase (Auth + PostgreSQL + Edge Functions)</span>
            <Badge variant={isSupabaseConfigured ? 'green' : 'yellow'}>
              {isSupabaseConfigured ? 'Configurado' : 'Modo Demonstração'}
            </Badge>
          </div>

          {FLOWS.map((flow) => (
            <div
              key={flow.name}
              className="rounded-lg border border-slate-200 p-4 space-y-1.5 dark:border-slate-800"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">{flow.name}</p>
                <Badge variant="blue">{flow.statusLabel}</Badge>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{flow.description}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Secret: <code className="font-mono">{flow.secret}</code> • Edge Function:{' '}
                <code className="font-mono">{flow.edgeFn}</code>
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
              Usuários Corporativos (@energisa.com.br)
            </CardTitle>
            <CardDescription className="mt-1">
              Novos colaboradores entram automaticamente como CONSULTA; use o formulário abaixo para alterar perfis.
            </CardDescription>
          </div>
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={loadUsers} disabled={loadingUsers}>
              <RefreshCw className={`h-3.5 w-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-5">
          {!isAdmin ? (
            <Alert variant="info">
              Apenas usuários com perfil <strong>ADMIN</strong> podem visualizar e alterar permissões de colaboradores.
            </Alert>
          ) : (
            <>
              {formMsg && <Alert variant="success">{formMsg}</Alert>}
              {formErr && <Alert variant="danger">{formErr}</Alert>}
              {usersError && <Alert variant="danger">{usersError}</Alert>}

              <form
                onSubmit={handleSaveUser}
                className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12 sm:items-end dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="space-y-1 sm:col-span-4">
                  <Label htmlFor="cfg-email">E-mail @energisa.com.br *</Label>
                  <Input
                    id="cfg-email"
                    type="email"
                    required
                    placeholder="nome.sobrenome@energisa.com.br"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1 sm:col-span-3">
                  <Label htmlFor="cfg-name">Nome completo</Label>
                  <Input
                    id="cfg-name"
                    placeholder="Nome do colaborador"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="cfg-role">Perfil</Label>
                  <Select id="cfg-role" value={role} onChange={(e) => setRole(e.target.value as AppRole)}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1 sm:col-span-1">
                  <Label htmlFor="cfg-active">Status</Label>
                  <Select
                    id="cfg-active"
                    value={active ? 'true' : 'false'}
                    onChange={(e) => setActive(e.target.value === 'true')}
                  >
                    <option value="true">Ativo</option>
                    <option value="false">Inativo</option>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit" className="w-full" disabled={saving}>
                    <UserPlus className="h-4 w-4" />
                    {saving ? 'Salvando…' : 'Salvar'}
                  </Button>
                </div>
              </form>

              {loadingUsers ? (
                <div className="flex items-center gap-2 py-6 text-sm text-slate-500 dark:text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Carregando usuários…
                </div>
              ) : (
                <TableWrapper>
                  <Table>
                    <THead>
                      <tr>
                        <Th>Nome</Th>
                        <Th>E-mail</Th>
                        <Th>Perfil</Th>
                        <Th>Status</Th>
                        <Th className="text-right">Ações</Th>
                      </tr>
                    </THead>
                    <tbody>
                      {users.map((u) => (
                        <tr key={u.email} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <Td className="font-medium text-slate-900 dark:text-slate-100">{u.full_name}</Td>
                          <Td className="font-mono text-xs">{u.email}</Td>
                          <Td>
                            <Badge variant="blue">{u.default_role}</Badge>
                          </Td>
                          <Td>
                            <Badge variant={u.active ? 'green' : 'red'}>{u.active ? 'Ativo' : 'Inativo'}</Badge>
                          </Td>
                          <Td className="text-right">
                            <Button variant="outline" size="sm" onClick={() => handleEditRow(u)}>
                              Editar
                            </Button>
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </TableWrapper>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
