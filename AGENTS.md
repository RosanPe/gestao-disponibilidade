# AGENTS.md — Regras Permanentes do Projeto

Este repositório implementa a **Plataforma de Gestão de Disponibilidades**. Todo agente ou desenvolvedor deve obedecer às regras abaixo.

## Arquitetura Obrigatória
- **Frontend estático** em `frontend/` (React, Vite, TypeScript, Tailwind CSS, `HashRouter`), hospedado no GitHub Pages com `VITE_BASE_PATH=/gestao-disponibilidade/`.
- **Backend** em `supabase/` (Auth OTP, PostgreSQL com RLS, Edge Functions). Não usar Cloudflare Workers nem Azure Functions.
- **Fonte oficial de dados e documentos:** SharePoint, acessado **exclusivamente** via Power Automate através de **exatamente três fluxos principais**:
  1. `PA_DISPONIBILIDADE_REGISTRAR` (`POWER_AUTOMATE_CREATE_URL`) — já validado; preservar payload compatível.
  2. `PA_DISPONIBILIDADE_ARQUIVOS` (`POWER_AUTOMATE_FILES_URL`) — operações `listar_arquivos` e `obter_arquivo` sob demanda.
  3. `PA_DISPONIBILIDADE_EXCLUIR` (`POWER_AUTOMATE_DELETE_URL`) — exclusão idempotente acionada apenas pelo backend.
- **Banco espelho:** `public.disponibilidades_mirror` no Supabase armazena somente metadados textuais. Dashboards, filtros, listagens e calendário leem sempre o espelho, nunca o SharePoint diretamente.

## Regras de Segurança Invioláveis
1. **Nunca** commitar URLs do Power Automate, tokens `sig=`, `service_role` ou arquivos `.env` reais no repositório, documentação, testes ou memória externa.
2. **Nunca** expor `POWER_AUTOMATE_*_URL` em variáveis `VITE_*` ou chamar Power Automate diretamente do frontend.
3. **Nunca** armazenar PDFs, imagens, binários ou Base64 no Supabase (incluindo colunas, `audit_logs`, `integration_logs` e Storage neste escopo inicial).
4. **Auth corporativa:** Supabase Auth por e-mail OTP / Magic Link e opção Microsoft (Azure OAuth) restrita exclusivamente ao domínio `@energisa.com.br` com bloqueio no trigger PostgreSQL (`handle_new_corporate_user`) e auto-provisionamento de perfil/papel (`CONSULTA` padrão ou papel definido em `authorized_users`). Perfis: `ADMIN`, `GESTOR`, `ANALISTA`, `FINANCEIRO`, `CONSULTA`.
5. **Exclusão protegida:** Apenas `ADMIN` e `GESTOR`, mediante confirmação e justificativa. Bloquear exclusão física se houver vínculo com lotes ou pagamentos protegidos. Usar soft-delete (`deleted_at`) no espelho e **nunca** apagar `audit_logs`.
6. **Modo demonstração transparente:** Quando não houver variáveis Supabase configuradas, exibir banner explícito de **DEMONSTRAÇÃO** e nunca simular que uma gravação real ocorreu.

## Comandos de Verificação
Execute dentro de `frontend/`:
- `npm run lint`
- `npm test`
- `VITE_BASE_PATH=/gestao-disponibilidade/ npm run build`

Verificação de segredos na raiz:
- Confirmar ausência de URLs `powerplatform.com` e parâmetros `sig=` nos arquivos versionados.
