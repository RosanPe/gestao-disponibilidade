# Plataforma de Gestão de Disponibilidades

Aplicação web corporativa para cadastro público, consulta, validação administrativa, visualização sob demanda de documentos, calendário, auditoria e controle financeiro (lotes, obras, rateios e pagamentos) de disponibilidades.

> **Estado atual:** Fase 1 — Protótipo funcional com dados demonstrativos claramente identificados como **DEMONSTRAÇÃO** quando as credenciais do Supabase não estão configuradas.

## Arquitetura Híbrida

- **Frontend (GitHub Pages):** React + Vite + TypeScript + Tailwind CSS + React Router (`HashRouter`) + Recharts + React Hook Form + Zod + Lucide React.
- **Backend (Supabase):** Supabase Auth (e-mail OTP restrito a `@energisa.com.br`, `shouldCreateUser: false`), PostgreSQL com RLS e Supabase Edge Functions.
- **Armazenamento Oficial (SharePoint via Power Automate):** 3 fluxos oficiais (`PA_DISPONIBILIDADE_REGISTRAR`, `PA_DISPONIBILIDADE_ARQUIVOS`, `PA_DISPONIBILIDADE_EXCLUIR`).

**Regra arquitetural:** O Supabase atua exclusivamente como banco espelho de metadados (`disponibilidades_mirror`) e controles operacionais/financeiros. PDFs, imagens, binários e Base64 **nunca** são armazenados no Supabase.

## Estrutura do Projeto

```text
gestao-disponibilidades/
├── frontend/                   # Aplicação React + Vite + TypeScript
│   └── src/
│       ├── auth/               # Contexto de autenticação e rotas protegidas
│       ├── components/         # Componentes UI reutilizáveis e banner de demo
│       ├── features/           # Módulos: disponibilidades, documentos, dashboard, calendario, lotes, pagamentos, obras, auditoria
│       ├── layouts/            # Layouts público e administrativo
│       ├── pages/              # Páginas mapeadas no HashRouter
│       ├── schemas/            # Validações Zod compatíveis com os contratos
│       ├── services/           # Clientes Supabase, dados demo e serviços de domínio
│       └── types/              # Tipagens TypeScript
├── supabase/
│   ├── config.toml             # Configuração local do Supabase CLI
│   ├── migrations/             # Schema PostgreSQL + RLS + índices + auditoria
│   └── functions/              # Edge Functions + adaptadores dos 3 fluxos Power Automate
├── docs/                       # PRD, Arquitetura, Modelo de Dados, Segurança, Integrações, Roadmap, Deploy
└── .github/workflows/          # Pipeline CI/CD para GitHub Pages
```

## Como Executar Localmente

```bash
cd frontend
npm install
npm run dev
```

Sem `.env` configurado, a aplicação inicia automaticamente em **modo DEMONSTRAÇÃO** (sem gravações reais no SharePoint ou Supabase).

### Comandos úteis (dentro de `frontend/`)

```bash
npm run lint    # Verificação ESLint
npm test      # Testes unitários e de componentes (Vitest)
npm run build   # Type-check e build estático em frontend/dist
```

## Configuração dos Secrets (Supabase Edge Functions)

Configure os segredos exclusivamente no ambiente protegido do Supabase (nunca no frontend ou no repositório):

```bash
supabase secrets set \
  POWER_AUTOMATE_CREATE_URL="<url-do-fluxo-01-apos-regenerar-sig>" \
  POWER_AUTOMATE_FILES_URL="<url-do-fluxo-02>" \
  POWER_AUTOMATE_DELETE_URL="<url-do-fluxo-03>" \
  ALLOWED_EMAIL_DOMAIN="energisa.com.br"
```

> **Alerta de segurança:** Antes de colocar o ambiente em produção, **regenere a chave `sig`** do gatilho HTTP do Power Automate (`PA_DISPONIBILIDADE_REGISTRAR`) caso ela tenha sido compartilhada em chats, logs ou e-mails.

## Documentação

- [PRD](docs/PRD.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Modelo de Dados](docs/DATA_MODEL.md)
- [Segurança](docs/SECURITY.md)
- [Integrações Power Automate](docs/INTEGRATIONS.md)
- [Roadmap](docs/ROADMAP.md)
- [Deploy no GitHub Pages](docs/DEPLOYMENT.md)
