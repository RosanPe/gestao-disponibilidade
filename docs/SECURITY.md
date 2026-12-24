# Segurança — Plataforma de Gestão de Disponibilidades

## 1. Gestão de Segredos
- URLs dos fluxos Power Automate são configuradas exclusivamente via **Supabase Secrets**:
  - `POWER_AUTOMATE_CREATE_URL`
  - `POWER_AUTOMATE_FILES_URL`
  - `POWER_AUTOMATE_DELETE_URL`
- Nenhuma dessas URLs pode existir em variáveis `VITE_*`, no código do frontend, no GitHub ou em logs.
- A chave `service_role` nunca é enviada ao navegador.

> **Ação obrigatória antes de produção:** Regenerar a chave `sig` do gatilho HTTP do Fluxo 01 (`PA_DISPONIBILIDADE_REGISTRAR`) caso tenha sido compartilhada em conversas ou ferramentas externas.

## 2. Controle de Acesso e Autenticação
- Supabase Auth com e-mail OTP / Magic Link (PKCE) e opção de SSO **Microsoft / Outlook** (`provider: 'azure'`).
- Restrição obrigatória ao domínio `@energisa.com.br` no frontend **e no banco de dados**: o trigger `handle_new_corporate_user` em `auth.users` rejeita (`RAISE EXCEPTION`) qualquer e-mail fora de `@energisa.com.br` antes da criação do usuário.
- Auto-provisionamento: colaboradores `@energisa.com.br` pré-cadastrados em `authorized_users` recebem seu papel configurado (ex.: `ADMIN`); demais entram automaticamente com perfil inicial `CONSULTA` (somente leitura) até elevação por um `ADMIN`.
- Todas as operações administrativas validam JWT + usuário ativo + perfil na tabela `user_roles` dentro das Edge Functions e nas policies RLS.

## 3. Proteção de Exclusão
- Apenas `ADMIN` e `GESTOR` podem acionar exclusão.
- Confirmação explícita e justificativa obrigatória (`min 10 caracteres`).
- Bloqueio automático de exclusão física quando a disponibilidade estiver vinculada a lotes protegidos ou pagamentos registrados.
- Soft-delete (`deleted_at`, `deleted_by`, `deletion_reason`) preserva referências históricas.
- `audit_logs` possui policy que bloqueia `UPDATE` e `DELETE`.

## 4. Proteção contra Vazamento de Dados e Binários
- Nenhum documento, imagem ou Base64 é persistido no Supabase.
- `integration_logs` e `audit_logs` passam por sanitização para remover chaves sensíveis (`sig`, `authorization`, `contentBase64`, `base64`, `arquivos`).

## 5. Endpoint Público (`submit-availability`)
- Validação rigorosa de schema (Zod/TypeScript) no servidor.
- Campo honeypot anti-spam e validação de limites de tamanho/datas.
- Recomenda-se adicionar rate-limiting por IP/origem em produção (API Gateway/WAF ou controle persistido).
