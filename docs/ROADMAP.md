# Roadmap — Plataforma de Gestão de Disponibilidades

## Fase 1 — Protótipo Funcional (Concluída nesta entrega)
- Documentação base (`docs/`, `README.md`, `AGENTS.md`).
- Frontend corporativo em React + Vite + TypeScript + Tailwind CSS (`HashRouter`).
- Portal público (`/solicitar`, `/confirmacao`) compatível com o payload do Fluxo 01.
- Portal administrativo (`/gestao`) com login preparado para OTP `@energisa.com.br`, dashboard, listagem, detalhes, visualizador de documentos preparado (Fluxo 02), exclusão protegida (Fluxo 03) e calendário.
- Estruturas iniciais de lotes, pagamentos, obras, auditoria e configurações.
- Migration PostgreSQL/RLS + Edge Functions + adaptadores Power Automate.
- Workflow GitHub Actions para GitHub Pages.

## Fase 2 — Integrações Reais & Auth Corporativa
- Regenerar a chave `sig` do Fluxo 01 e ajustar sua ação de resposta JSON para o contrato de `INTEGRATIONS.md`.
- Construir os fluxos `PA_DISPONIBILIDADE_ARQUIVOS` e `PA_DISPONIBILIDADE_EXCLUIR` no Power Automate.
- Criar projeto Supabase, aplicar migrations, configurar secrets e publicar Edge Functions.
- Configurar SMTP próprio para envio de OTP `@energisa.com.br`.
- Ativar upload real de anexos no formulário público respeitando limites de tamanho.

## Fase 3 — Módulos Financeiros Completos
- Fluxo completo de montagem, aprovação e fechamento de lotes.
- Rateio por obra e centro de custo com validação de soma = 100%.
- Baixa de pagamentos com comprovante no SharePoint e conciliação.
- Extensão compatível do Fluxo 01 para sincronizar alterações de status no SharePoint.

## Fase 4 — Governança Corporativa & Observabilidade
- Integração com Microsoft Entra ID (SSO corporativo) aproveitando `profiles.entra_oid`.
- Rotina de reconciliação periódica entre `disponibilidades_mirror` e SharePoint.
- Alertas de falhas de integração (`sync_status = 'error'`) e métricas de SLA.
