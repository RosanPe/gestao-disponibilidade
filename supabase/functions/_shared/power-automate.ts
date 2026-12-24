// Adaptador tipado para os três fluxos oficiais do Power Automate.
// Nenhuma URL real deve existir no código: apenas Deno.env.get("POWER_AUTOMATE_*_URL").

export interface CreateAvailabilityPayload {
  solicitante: string;
  empresa: string;
  contrato: string;
  dataInicio: string; // YYYY-MM-DD
  dataFim: string; // YYYY-MM-DD
  valorSolicitado: string; // ex.: "1500.00"
  justificativa: string;
  arquivos: Array<{
    nome: string;
    contentType: string;
    tamanho: number;
    conteudoBase64: string;
  }>;
}

export interface CreateAvailabilityResponse {
  sucesso: boolean;
  sharepointItemId: string;
  protocolo: string;
  status: string;
  caminhoPasta: string;
  dataCriacao: string;
}

export interface ListFilesRequest {
  acao: "listar_arquivos";
  sharepointItemId: string;
  caminhoPasta: string;
}

export interface GetFileRequest {
  acao: "obter_arquivo";
  sharepointItemId: string;
  caminhoPasta: string;
  fileId: string;
}

export interface DeleteAvailabilityRequest {
  sharepointItemId: string;
  caminhoPasta: string;
  justificativa: string;
  requestId: string;
}

async function postToPowerAutomate<T>(
  secretName: "POWER_AUTOMATE_CREATE_URL" | "POWER_AUTOMATE_FILES_URL" | "POWER_AUTOMATE_DELETE_URL",
  payload: unknown,
  timeoutMs = 25000,
): Promise<{ status: number; data: T }> {
  const endpoint = Deno.env.get(secretName);
  if (!endpoint) {
    throw new Error(`Secret ${secretName} não configurado no ambiente Supabase.`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: unknown = {};
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { raw: rawText.slice(0, 300) };
      }
    }

    if (!response.ok) {
      throw new Error(`Power Automate retornou HTTP ${response.status}`);
    }

    return { status: response.status, data: parsed as T };
  } finally {
    clearTimeout(timer);
  }
}

export function invokeCreateFlow(payload: CreateAvailabilityPayload) {
  return postToPowerAutomate<CreateAvailabilityResponse>("POWER_AUTOMATE_CREATE_URL", payload);
}

export function invokeUpdateStatusExtension(payload: {
  acao: "atualizar_status";
  sharepointItemId: string;
  status: string;
  parecer: string;
  valorAprovado?: string;
}) {
  return postToPowerAutomate<{ sucesso: boolean; status: string }>("POWER_AUTOMATE_CREATE_URL", payload);
}

export function invokeFilesFlow<T>(payload: ListFilesRequest | GetFileRequest) {
  return postToPowerAutomate<T>("POWER_AUTOMATE_FILES_URL", payload);
}

export function invokeDeleteFlow(payload: DeleteAvailabilityRequest) {
  return postToPowerAutomate<{ sucesso: boolean; jaRemovido?: boolean; mensagem?: string }>(
    "POWER_AUTOMATE_DELETE_URL",
    payload,
  );
}
