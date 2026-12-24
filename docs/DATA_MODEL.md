# Modelo de Dados — Supabase (PostgreSQL)

## 1. Tabela Principal: `public.disponibilidades_mirror`
Espelho textual dos registros oficiais mantidos na lista SharePoint.

| Coluna | Tipo | Origem / Observação |
|---|---|---|
| `id` | `UUID` | PK gerada pelo Supabase |
| `sharepoint_item_id` | `TEXT UNIQUE` | ID oficial do item na lista SharePoint |
| `protocolo` | `TEXT UNIQUE` | Protocolo gerado pelo SharePoint/Power Automate |
| `solicitante` | `TEXT` | Formulário |
| `empresa` | `TEXT` | `(RE) ENERGISA`, `SOLLUZ`, `RENASCER`, `MEGASUL`, `B.TOBACE` |
| `regional` | `TEXT` | `Oeste`, `Leste`, `Norte`, `Sul`, `Centro` |
| `obra` | `TEXT` | Somente dígitos (ex.: `010260000`) |
| `data_inicio` | `DATE` | Formulário |
| `data_fim` | `DATE` | Formulário (`CHECK data_fim >= data_inicio`) |
| `valor_solicitado` | `NUMERIC(14,2)` | Formulário |
| `valor_aprovado` | `NUMERIC(14,2)` | Validação administrativa (separado do solicitado) |
| `justificativa` | `TEXT` | Formulário |
| `status` | `TEXT` | SharePoint (`Pendente`, `Aprovada`, `Reprovada`, `Paga`) |
| `caminho_pasta` | `TEXT` | Ex.: `/Documentos/Disponibilidade/6` |
| `source_created_at` | `TIMESTAMPTZ` | Data original no SharePoint |
| `source_updated_at` | `TIMESTAMPTZ` | Última atualização no SharePoint |
| `created_at` | `TIMESTAMPTZ` | Sistema |
| `updated_at` | `TIMESTAMPTZ` | Sistema (trigger) |
| `sync_status` | `TEXT` | `synced`, `pending`, `error` |
| `sync_error` | `TEXT` | Mensagem resumida (sem payloads sensíveis ou Base64) |
| `deleted_at` | `TIMESTAMPTZ` | Soft-delete após exclusão confirmada no Fluxo 03 |
| `deleted_by` | `UUID` | Usuário responsável pela exclusão |
| `deletion_reason` | `TEXT` | Justificativa obrigatória da exclusão |

**Índices:** `sharepoint_item_id`, `protocolo`, `empresa`, `regional`, `obra`, `status`, `(data_inicio, data_fim)`, `deleted_at`.

## 2. Tabelas Complementares
- `authorized_users`: lista pré-aprovada de e-mails `@energisa.com.br` e perfil inicial.
- `profiles`: dados do usuário autenticado, `active`, `entra_oid` (preparação Entra ID).
- `user_roles`: relação `user_id` ↔ `role` (`ADMIN`, `GESTOR`, `ANALISTA`, `FINANCEIRO`, `CONSULTA`).
- `obras`: cadastro de obras e centros de custo.
- `lotes`: agrupamentos financeiros com status e competência.
- `lote_itens`: vínculo entre lote e `sharepoint_item_id`, registrando valor incluído no lote.
- `rateios`: divisão percentual/monetária de um item de lote por `obra_id`.
- `pagamentos`: liquidações financeiras com `idempotency_key UNIQUE` para impedir duplicidade.
- `validacoes`: histórico de pareceres (`Aprovar`, `Reprovar`, `Marcar como Paga`, `Retornar para Pendente`).
- `audit_logs`: trilha imutável de auditoria (nunca apagada, preservada após soft-delete).
- `integration_logs`: registro sanitizado de chamadas aos 3 fluxos Power Automate (sem URLs com `sig`, sem binários e sem Base64).
- `system_settings`: parâmetros gerais não secretos.
