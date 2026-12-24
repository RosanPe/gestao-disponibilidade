# PRD — Plataforma de Gestão de Disponibilidades

## 1. Objetivo
Disponibilizar uma plataforma web corporativa para registro público de disponibilidades por terceiros e gestão administrativa interna (consulta, validação, visualização sob demanda de documentos, calendário, auditoria e controle financeiro de lotes, obras, rateios e pagamentos).

## 2. Ambientes e Rotas (`HashRouter`)

### Portal Público
- `/solicitar`: Formulário público para cadastro de disponibilidades.
- `/confirmacao`: Confirmação de envio com exibição do protocolo gerado (ou aviso explícito de demonstração).

### Portal Administrativo
- `/gestao/login`: Acesso via Supabase Auth OTP (`@energisa.com.br`, `shouldCreateUser: false`).
- `/gestao`: Dashboard executivo com KPIs, filtros (Empresa, Regional, Status) e comparativo mensal (Ano, Trimestre/Semestre, Valores/Quantidade) sobre o banco espelho.
- `/gestao/disponibilidades`: Listagem filtrável (Empresa, Regional, Obra, Status, Período), busca textual e paginação.
- `/gestao/disponibilidades/:id`: Detalhamento com abas *Dados gerais*, *Documentos*, *Validação* e *Histórico*, além de ações operacionais e exclusão protegida.
- `/gestao/calendario`: Calendário mensal com filtros e detecção de sobreposição de períodos.
- `/gestao/lotes`: Estrutura inicial de gestão de lotes financeiros.
- `/gestao/pagamentos`: Estrutura inicial de pagamentos com separação de valores e prevenção de duplicidade.
- `/gestao/obras`: Cadastro inicial de obras.
- `/gestao/auditoria`: Histórico imutável de operações.
- `/gestao/configuracoes`: Usuários autorizados, perfis e status de integração dos 3 fluxos Power Automate (sem exibir URLs ou segredos).

## 3. Perfis de Acesso (RBAC)
| Perfil | Consulta | Validação | Exclusão | Lotes / Pagamentos | Usuários / Config |
|---|---|---|---|---|---|
| `ADMIN` | Total | Sim | Sim (com trava financeira) | Total | Total |
| `GESTOR` | Total | Sim | Sim (com trava financeira) | Gerenciar | Visualizar |
| `ANALISTA` | Total | Sim | Não | Visualizar | Não |
| `FINANCEIRO` | Total | Não | Não | Total | Não |
| `CONSULTA` | Somente leitura | Não | Não | Somente leitura | Não |

## 4. Escopo da Fase 1 (Protótipo)
- Layout público e administrativo corporativo (tema claro, azul principal).
- Formulário público compatível com o payload já validado do Fluxo 01.
- Tela de confirmação de protocolo.
- Login administrativo preparado para OTP Supabase (com acesso demo claramente identificado na ausência de `.env`).
- Dashboard, listagem, detalhes, visualizador de documentos preparado (Fluxo 02 sob demanda), exclusão protegida (Fluxo 03), calendário com detecção de sobreposição e estrutura inicial de lotes, pagamentos, obras e auditoria.
- Schema SQL + RLS + Edge Functions prontos para conexão real.
- Pipeline GitHub Actions para GitHub Pages.
