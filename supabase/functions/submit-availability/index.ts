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

interface SharePointFileLink {
  nome: string;
  url: string;
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function joinSharePointUrl(baseUrl: string, relativePath: string): string | null {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  if (!isHttpUrl(cleanBase)) return null;
  const rawRel = relativePath.trim();
  if (!rawRel) return cleanBase;
  const encodedSegments = rawRel
    .split("/")
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  return encodedSegments ? `${cleanBase}/${encodedSegments}` : cleanBase;
}

function extractArquivosLinks(raw: unknown): SharePointFileLink[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: SharePointFileLink[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const candidateUrl = obj.url ?? obj.link ?? obj.sharepointUrl ?? obj.href;
    if (!isHttpUrl(candidateUrl)) continue;
    const url = candidateUrl.trim();
    if (seen.has(url)) continue;
    seen.add(url);
    const nome = String(obj.nome ?? obj.name ?? obj.fileName ?? "Anexo").trim() || "Anexo";
    result.push({ nome, url });
  }
  return result;
}

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "42703") return true;
  const msg = String(error.message ?? "").toLowerCase();
  return msg.includes("link_arquivo") || msg.includes("arquivos_links");
}

interface CreateAvailabilityPayload {
  solicitante: string;
  empresa: string;
  regional: string;
  obra: string;
  dataSolicitacao: string;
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
      dataSolicitacao: dataInicio,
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

    const rawLinkCandidato =
      rawData.linkArquivo ??
      rawData.link_arquivo ??
      rawData.urlArquivo ??
      rawData.sharepointUrl ??
      rawData.linkImagem ??
      rawData.linkDocumento ??
      rawData.link;

    let linkArquivo: string | null = isHttpUrl(rawLinkCandidato) ? rawLinkCandidato.trim() : null;
    let arquivosLinks: SharePointFileLink[] = extractArquivosLinks(
      rawData.arquivosLinks ?? rawData.arquivos_links ?? rawData.linksArquivos,
    );

    if (!linkArquivo && isHttpUrl(caminhoPasta)) {
      linkArquivo = caminhoPasta;
    }

    // Fallback: se o Fluxo 01 retornar apenas caminhoPasta relativo, monta links HTTPS a partir da base configurada
    if (arquivosLinks.length === 0 && !linkArquivo && caminhoPasta && !isHttpUrl(caminhoPasta)) {
      let baseUrl = (Deno.env.get("SHAREPOINT_BASE_URL") ?? "").trim();
      if (!baseUrl) {
        try {
          const { data: settingRow } = await adminClient
            .from("system_settings")
            .select("value")
            .eq("key", "sharepoint_base_url")
            .maybeSingle();
          const val = settingRow?.value;
          if (typeof val === "string") {
            baseUrl = val.trim();
          } else if (val && typeof val === "object" && typeof (val as Record<string, unknown>).url === "string") {
            baseUrl = String((val as Record<string, unknown>).url).trim();
          }
        } catch {
          // ignore settings read errors
        }
      }

      if (isHttpUrl(baseUrl)) {
        if (arquivos.length > 0) {
          for (const arq of arquivos) {
            const relFile = `${caminhoPasta.replace(/\/+$/, "")}/${arq.nome}`;
            const fullUrl = joinSharePointUrl(baseUrl, relFile);
            if (fullUrl) {
              arquivosLinks.push({ nome: arq.nome, url: fullUrl });
            }
          }
          if (arquivosLinks.length > 0) {
            linkArquivo = arquivosLinks[0].url;
          }
        } else {
          linkArquivo = joinSharePointUrl(baseUrl, caminhoPasta);
        }
      }
    }

    if (!linkArquivo && arquivosLinks.length > 0) {
      linkArquivo = arquivosLinks[0].url;
    }

    // Espelhamento somente após confirmação do fluxo (sem arquivos/Base64; apenas links HTTPS opcionais)
    const baseMirrorPayload = {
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
    };

    let { error: mirrorError } = await adminClient.from("disponibilidades_mirror").upsert(
      {
        ...baseMirrorPayload,
        link_arquivo: linkArquivo,
        arquivos_links: arquivosLinks,
      },
      { onConflict: "sharepoint_item_id" },
    );

    if (isMissingColumnError(mirrorError)) {
      // Compatibilidade com bancos que ainda não aplicaram a migration 202612270004
      const fallbackResult = await adminClient
        .from("disponibilidades_mirror")
        .upsert(baseMirrorPayload, { onConflict: "sharepoint_item_id" });
      mirrorError = fallbackResult.error;
    }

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
          linkArquivo,
          arquivosLinks,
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
      metadata: {
        protocolo,
        caminhoPasta,
        quantidadeArquivos: arquivos.length,
        quantidadeLinks: arquivosLinks.length,
        syncStatus,
      },
    });

    try {
      await adminClient.from("audit_logs").insert({
        actor_id: null,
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
      linkArquivo,
      arquivosLinks,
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
