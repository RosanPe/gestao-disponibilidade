# Arquitetura — Plataforma de Gestão de Disponibilidades

## 1. Visão Geral

```mermaid
flowchart LR
  Publico["Portal Público (GitHub Pages)"] -->|"HTTPS + JWT/Anon"| EF["Supabase Edge Functions"]
  Admin["Portal Administrativo (GitHub Pages)"] -->|"Auth OTP + JWT"| EF
  Admin -->|"Consultas rápidas (RLS)"| DB[("PostgreSQL: disponibilidades_mirror")]
  EF -->|"UPSERT / Soft Delete / Auditoria"| DB
  EF -->|"Fluxo 01 / 02 / 03 (Secrets)"| PA["Power Automate"]
  PA -->|"Fonte oficial + Documentos"| SP[("SharePoint List & Library")]
```

## 2. Princípios Arquiteturais
- **SharePoint como fonte oficial:** Todas as disponibilidades originais e seus anexos vivem no SharePoint.
- **Supabase como banco espelho e complementar:** Armazena somente metadados textuais em `disponibilidades_mirror`, autenticação, permissões, auditoria, lotes, obras, rateios e pagamentos.
- **Zero binários no Supabase:** Nenhum PDF, imagem, arquivo ou Base64 é persistido em tabelas, logs ou Storage.
- **Leitura rápida:** Dashboard, listagens, filtros, gráficos e calendário consultam exclusivamente `disponibilidades_mirror`.
- **Documentos sob demanda:** O Fluxo 02 (`PA_DISPONIBILIDADE_ARQUIVOS`) só é acionado quando o usuário abre os detalhes de uma disponibilidade e acessa a aba de documentos.

## 3. Autenticação e Evolução
- **Atual:** Supabase Auth por e-mail OTP com `shouldCreateUser: false`, exigindo domínio `@energisa.com.br` e registro prévio em `authorized_users` / `profiles`.
- **SMTP próprio:** Previsto nas configurações de Auth do Supabase para produção.
- **Futuro (Microsoft Entra ID):** A tabela `profiles` já inclui coluna `entra_oid` para vincular contas corporativas sem refatorar RLS ou auditoria.

## 4. Separação de Ambientes
- **Sem variáveis Supabase (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`):** Frontend opera em modo **DEMONSTRAÇÃO**, exibindo banner permanente e usando dados locais em memória.
- **Com variáveis Supabase configuradas:** Frontend autentica via OTP e consome banco e Edge Functions reais.
