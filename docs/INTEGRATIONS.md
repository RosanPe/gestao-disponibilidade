# Integrações — Os Três Fluxos do Power Automate

A plataforma integra-se ao SharePoint por meio de **exatamente três fluxos** no Power Automate, acionados exclusivamente pelas Supabase Edge Functions.

> Os endereços completos (incluindo `sig`) **não** são armazenados neste repositório. Use `POWER_AUTOMATE_CREATE_URL`, `POWER_AUTOMATE_FILES_URL` e `POWER_AUTOMATE_DELETE_URL` nos secrets do Supabase.

---

## Fluxo 01 — `PA_DISPONIBILIDADE_REGISTRAR`
**Secret:** `POWER_AUTOMATE_CREATE_URL`  
**Edge Function:** `submit-availability`  
**Status:** Fluxo de cadastro já validado — payload preservado.

### Payload de entrada (JSON Schema oficial do gatilho)
```json
{
  "solicitante": "João da Silva",
  "empresa": "(RE) ENERGISA",
  "regional": "Centro",
  "obra": "010260000",
  "dataInicio": "2026-12-23",
  "dataFim": "2026-12-31",
  "valorSolicitado": "1500.00",
  "justificativa": "Teste completo",
  "arquivos": [
    {
      "nome": "comprovante.pdf",
      "conteudoBase64": "<base64-sem-prefixo-data-url>"
    }
  ]
}
```

### Domínios permitidos
- **Empresas:** `(RE) ENERGISA`, `SOLLUZ`, `RENASCER`, `MEGASUL`, `B.TOBACE`
- **Regionais:** `Oeste`, `Leste`, `Norte`, `Sul`, `Centro`
- **Obra:** somente dígitos numéricos (ex.: `010260000`)
- **Status:** `Pendente`, `Aprovada`, `Reprovada`, `Paga`

### Mapeamento na Lista SharePoint
| Campo do payload | Exemplo gravado na lista |
|---|---|
| `solicitante` | `João da Silva` |
| `empresa` | `(RE) ENERGISA` |
| `regional` | `Centro` |
| `obra` | `010260000` |
| `dataInicio` | `23/12/2026` |
| `dataFim` | `31/12/2026` |
| `valorSolicitado` | `1500.00` |
| `justificativa` | `Teste completo` |
| *(gerado)* Status inicial | `Pendente` |
| *(gerado)* Caminho da pasta | `/Documentos/Disponibilidade/<id>` (ex.: `/Documentos/Disponibilidade/6`) |

### Resposta JSON esperada pelo espelho
```json
{
  "sucesso": true,
  "sharepointItemId": "6",
  "protocolo": "DISP-2026-000006",
  "status": "Pendente",
  "caminhoPasta": "/Documentos/Disponibilidade/6",
  "dataCriacao": "2026-12-23T14:00:00Z"
}
```

### Regra de consistência
1. A Edge Function executa `UPSERT` em `disponibilidades_mirror` **somente** após confirmação do SharePoint.
2. Caso o SharePoint grave com sucesso e o espelhamento no Supabase falhe, registrar a inconsistência em `integration_logs` e retornar mensagem clara sem induzir o terceiro a reenviar a mesma solicitação.

### Extensão futura compatível (atualização de status)
Para refletir aprovações/reprovações no SharePoint sem quebrar o cadastro atual, adicionar um ramo opcional `acao: "atualizar_status"` no Fluxo 01 (mantendo ausência de `acao` como criação padrão).

---

## Fluxo 02 — `PA_DISPONIBILIDADE_ARQUIVOS`
**Secret:** `POWER_AUTOMATE_FILES_URL`  
**Edge Functions:** `get-availability-files` e `get-file-content`  
**Execução:** Apenas sob demanda quando o usuário abre os detalhes de uma disponibilidade.

### Operação 1 — `listar_arquivos`
**Request:**
```json
{
  "acao": "listar_arquivos",
  "sharepointItemId": "6",
  "caminhoPasta": "/Shared Documents/Disponibilidade/6"
}
```
**Response:**
A Edge Function `get-availability-files` aceita tanto o formato padronizado abaixo quanto o array bruto retornado diretamente pela ação **`List folder`** do SharePoint no Power Automate (`Id`, `Name`, `DisplayName`, `Path`, `Size`, `MediaType`, `IsFolder`):
```json
{
  "sucesso": true,
  "arquivos": [
    {
      "fileId": "sp-file-01",
      "fileName": "comprovante.pdf",
      "contentType": "application/pdf",
      "fileSize": 245760,
      "fileExtension": "pdf",
      "caminhoArquivo": "/Shared Documents/Disponibilidade/6/comprovante.pdf"
    }
  ]
}
```

### Operação 2 — `obter_arquivo`
**Request:**
```json
{
  "acao": "obter_arquivo",
  "sharepointItemId": "6",
  "caminhoPasta": "/Shared Documents/Disponibilidade/6",
  "fileId": "sp-file-01",
  "caminhoArquivo": "/Shared Documents/Disponibilidade/6/comprovante.pdf"
}
```
**Response:**
- A Edge Function `get-file-content` aceita tanto o retorno nativo da ação **`Get file content`** do SharePoint (`{ "$content-type": "...", "$content": "..." }`) quanto o formato padronizado abaixo (nunca persistido no Supabase):
- Para PDFs e imagens pequenos: `{ "sucesso": true, "mode": "base64", "fileName": "...", "contentType": "...", "contentBase64": "..." }`.
- Para arquivos grandes: `{ "sucesso": true, "mode": "sharepoint_url", "fileName": "...", "contentType": "...", "sharepointUrl": "https://..." }`.

---

## Fluxo 03 — `PA_DISPONIBILIDADE_EXCLUIR`
**Secret:** `POWER_AUTOMATE_DELETE_URL`  
**Edge Function:** `delete-availability`  
**Execução:** Exclusiva pelo backend (`ADMIN` ou `GESTOR`).

### Request
```json
{
  "sharepointItemId": "6",
  "caminhoPasta": "/Documentos/Disponibilidade/6",
  "justificativa": "Registro cadastrado em duplicidade.",
  "requestId": "uuid-idempotente"
}
```

### Comportamento obrigatório
1. Operação **idempotente** (tratar graciosamente se item/pasta já não existirem).
2. Excluir documentos da pasta → excluir pasta → excluir item na lista SharePoint.
3. No sucesso, a Edge Function aplica soft-delete (`deleted_at`, `deleted_by`, `deletion_reason`) em `disponibilidades_mirror` e preserva `audit_logs`.
