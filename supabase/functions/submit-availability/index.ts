// Edge Function autocontida (sem imports relativos ../_shared/) para facilitar
// tanto o deploy via Supabase CLI quanto a colagem direta no Editor web.
// Secret obrigatório: POWER_AUTOMATE_CREATE_URL (nunca expor no frontend).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

const EMPRESAS_PERMITIDAS = new Set([
  "(RE) ENERGISA",
  "SOLLUZ",
  "RENASCER",
  "MEGASUL",
  "B.TOBACE",
]);

const REGIONAIS_PERMITIDAS = new Set(["Oeste", "Leste", "Norte", "Sul", "Centro"]);
const STATUS_PERMITIDOS = new Set(["Pendente", "Aprovada", "Reprovada", "Paga"]);

const FORBIDDEN_LOG_KEYS = new Set([
  "contentbase64",
  "conteudobase64",
  "base64",
  "arquivos",
  "filecontent",
  "authorization",
  "sig",
  "apikey",
  "password",
]);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function sanitizeForLog(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (FORBIDDEN_LOG_KEYS.has(key.toLowerCase())) {
      result[key] = "[REDACTED]";
    } else if (typeof value === "string" && value.length > 500) {
      result[key] = `${value.slice(0, 200)}… [truncated]`;
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      result[key] = sanitizeForLog(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function normalizeDecimal(value: unknown): string | null {
  const str = String(value ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(str)) return null;
  const num = Number(str);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num.toFixed(2);
}

interface CreateAvailabilityPayload {
  solicitante: string;
  empresa: string;
  regional: string;
  obra: string;
  dataInicio: string;
  dataFim: string;
  valorSolicitado: string;
  justificativa: string;
  arquivos: Array<{ nome: string; conteudoBase64: string }>;
}

async function invokeCreateFlow(payload: CreateAvailabilityPayload, timeoutMs = 25000) {
  const endpoint = Deno.env.get("POWER_AUTOMATE_CREATE_URL");
  if (!endpoint) {
    throw new Error("Secret POWER_AUTOMATE_CREATE_URL não configurado no ambiente Supabase.");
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
    let parsed: Record<string, unknown> = {};
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = { raw: rawText.slice(0, 300) };
      }
    }

    if (!response.ok) {
      throw new Error(`Power Automate retornou HTTP ${response.status}`);
    }

    return { status: response.status, data: parsed };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ erro: "Método não permitido." }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ sucesso: false, erro: "Configuração interna do Supabase ausente." }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const requestId = crypto.randomUUID();
  const startedAt = Date.now();

  const logIntegration = async (entry: {
    operation: string;
    sharepointItemId?: string | null;
    httpStatus?: number | null;
    success: boolean;
    errorMessage?: string | null;
    metadata?: Record<string, unknown>;
  }) => {
    try {
      await adminClient.from("integration_logs").insert({
        flow_name: "PA_DISPONIBILIDADE_REGISTRAR",
        operation: entry.operation,
        request_id: requestId,
        sharepoint_item_id: entry.sharepointItemId ?? null,
        http_status: entry.httpStatus ?? null,
        success: entry.success,
        error_message: entry.errorMessage ? entry.errorMessage.slice(0, 500) : null,
        duration_ms: Date.now() - startedAt,
        metadata: sanitizeForLog(entry.metadata ?? {}),
      });
    } catch {
      // não interrompe resposta por falha de log
    }
  };

  try {
    const body = (await req.json()) as Record<string, unknown>;

    // Proteção básica anti-spam (honeypot)
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return jsonResponse({ sucesso: false, erro: "Solicitação rejeitada." }, 400);
    }

    const solicitante = String(body.solicitante ?? "").trim();
    const empresa = String(body.empresa ?? "").trim();
    const regional = String(body.regional ?? "").trim();
    const obra = String(body.obra ?? "").trim();
    const dataSolicitacao = String(body.dataSolicitacao ?? "").trim();
    const dataInicio = dataSolicitacao || String(body.dataInicio ?? "").trim();
    const dataFim = dataSolicitacao || String(body.dataFim ?? "").trim() || dataInicio;
    const valorSolicitado = normalizeDecimal(body.valorSolicitado);
    const justificativa = String(body.justificativa ?? "").trim();
    const rawArquivos = Array.isArray(body.arquivos) ? body.arquivos : [];

    const arquivos = rawArquivos
      .filter(
        (item): item is { nome: string; conteudoBase64: string } =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as Record<string, unknown>).nome === "string" &&
          typeof (item as Record<string, unknown>).conteudoBase64 === "string",
      )
      .map((item) => ({
        nome: item.nome.trim(),
        conteudoBase64: item.conteudoBase64,
      }));

    if (
      solicitante.length < 3 ||
      !EMPRESAS_PERMITIDAS.has(empresa) ||
      !REGIONAIS_PERMITIDAS.has(regional) ||
      !/^\d{4,20}$/.test(obra) ||
      !isIsoDate(dataInicio) ||
      !isIsoDate(dataFim) ||
      dataFim < dataInicio ||
      valorSolicitado === null ||
      justificativa.length < 5
    ) {
      return jsonResponse({ sucesso: false, erro: "Dados obrigatórios inválidos ou incompletos." }, 400);
    }

    const payload: CreateAvailabilityPayload = {
      solicitante,
      empresa,
      regional,
      obra,
      dataInicio,
      dataFim,
      valorSolicitado,
      justificativa,
      arquivos,
    };

    const { status, data: rawData } = await invokeCreateFlow(payload);
    const rawId = rawData.sharepointItemId ?? rawData.itemId ?? rawData.id ?? rawData.ID;
    const hasRemoteId = rawId !== undefined && rawId !== null && String(rawId).trim().length > 0;
    const isHttpSuccess = status >= 200 && status < 300;

    if (!isHttpSuccess || (rawData.sucesso === false && !hasRemoteId)) {
      await logIntegration({
        operation: "create",
        httpStatus: status,
        success: false,
        errorMessage: "Fluxo 01 não retornou confirmação nem sharepointItemId.",
      });
      return jsonResponse({ sucesso: false, erro: "Não foi possível confirmar a gravação no SharePoint." }, 502);
    }

    const sharepointItemId = hasRemoteId
      ? String(rawId).trim()
      : `PA-${requestId.slice(0, 8).toUpperCase()}`;
    const protocolo = String(
      rawData.protocolo ?? (hasRemoteId ? `DISP-${sharepointItemId}` : sharepointItemId),
    ).trim();
    const caminhoPasta = String(
      rawData.caminhoPasta ?? (hasRemoteId ? `/Documentos/Disponibilidade/${sharepointItemId}` : ""),
    ).trim();
    const candidateStatus = String(rawData.status ?? "Pendente").trim();
    const spStatus = STATUS_PERMITIDOS.has(candidateStatus) ? candidateStatus : "Pendente";
    const syncStatus = hasRemoteId ? "synced" : "pending";

    // Espelhamento somente após confirmação do fluxo (sem arquivos/Base64)
    const { error: mirrorError } = await adminClient.from("disponibilidades_mirror").upsert(
      {
        sharepoint_item_id: sharepointItemId,
        protocolo: protocolo || null,
        solicitante,
        empresa,
        regional,
        obra,
        data_inicio: dataInicio,
        data_fim: dataFim,
        valor_solicitado: Number(valorSolicitado),
        justificativa,
        status: spStatus,
        caminho_pasta: caminhoPasta,
        source_created_at:
          typeof rawData.dataCriacao === "string" && rawData.dataCriacao.trim().length > 0
            ? rawData.dataCriacao
            : new Date().toISOString(),
        sync_status: syncStatus,
        sync_error: null,
      },
      { onConflict: "sharepoint_item_id" },
    );

    if (mirrorError) {
      await logIntegration({
        operation: "mirror_upsert",
        sharepointItemId,
        httpStatus: status,
        success: false,
        errorMessage: mirrorError.message,
      });

      return jsonResponse(
        {
          sucesso: true,
          espelhoPendente: true,
          sharepointItemId,
          protocolo,
          status: spStatus,
          caminhoPasta,
          mensagem:
            "Solicitação registrada com sucesso. A atualização no painel está em sincronização; não envie novamente.",
        },
        202,
      );
    }

    await logIntegration({
      operation: "create",
      sharepointItemId,
      httpStatus: status,
      success: true,
      metadata: { protocolo, caminhoPasta, quantidadeArquivos: arquivos.length, syncStatus },
    });

    try {
      await adminClient.from("audit_logs").insert({
        actor_email: "portal-publico",
        actor_role: "PUBLICO",
        action: "CREATE_AVAILABILITY",
        entity_type: "disponibilidade",
        sharepoint_item_id: sharepointItemId,
        protocolo,
        metadata: sanitizeForLog({ empresa, regional, obra, valorSolicitado }),
      });
    } catch {
      // não interrompe resposta por falha de auditoria
    }

    return jsonResponse({
      sucesso: true,
      espelhoPendente: !hasRemoteId,
      sharepointItemId,
      protocolo,
      status: spStatus,
      caminhoPasta,
      dataCriacao:
        typeof rawData.dataCriacao === "string" && rawData.dataCriacao.trim().length > 0
          ? rawData.dataCriacao
          : new Date().toISOString(),
      ...(hasRemoteId
        ? {}
        : {
            mensagem:
              "Solicitação enviada ao fluxo com sucesso (resposta sem ID do SharePoint). Não envie novamente.",
          }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro interno ao enviar disponibilidade.";
    await logIntegration({
      operation: "create",
      success: false,
      errorMessage: message,
    });
    return jsonResponse({ sucesso: false, erro: message }, 500);
  }
});
