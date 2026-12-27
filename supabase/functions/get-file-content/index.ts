// Edge Function autocontida — Fluxo 02 (obter_arquivo sob demanda).
// Secret obrigatório: POWER_AUTOMATE_FILES_URL.
// IMPORTANTE: conteúdo Base64 temporário NUNCA é salvo em tabelas ou logs do Supabase.
// Aceita tanto resposta customizada `{ mode, contentBase64 / sharepointUrl }` quanto
// o retorno nativo do SharePoint `Get file content` (`{ "$content-type", "$content" }`).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function inferMimeFromName(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    pdf: "application/pdf",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
    bmp: "image/bmp",
    svg: "image/svg+xml",
  };
  return map[ext] ?? "application/octet-stream";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ erro: "Método não permitido." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return jsonResponse({ erro: "Configuração Supabase ausente." }, 500);

  const adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const startedAt = Date.now();
  const requestId = crypto.randomUUID();

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ erro: "Token de autenticação ausente." }, 401);
    }

    const jwt = authHeader.replace("Bearer ", "").trim();
    const { data: userData, error: userError } = await adminClient.auth.getUser(jwt);
    if (userError || !userData.user?.email) {
      return jsonResponse({ erro: "Sessão inválida ou expirada." }, 401);
    }

    const allowedDomain = (Deno.env.get("ALLOWED_EMAIL_DOMAIN") ?? "energisa.com.br").toLowerCase();
    if (!userData.user.email.toLowerCase().endsWith(`@${allowedDomain}`)) {
      return jsonResponse({ erro: `Domínio não autorizado. Utilize @${allowedDomain}.` }, 403);
    }

    const { data: profile } = await adminClient
      .from("profiles")
      .select("id, active")
      .eq("id", userData.user.id)
      .maybeSingle();
    if (!profile || !profile.active) {
      return jsonResponse({ erro: "Usuário não autorizado ou inativo." }, 403);
    }

    const { sharepointItemId, fileId, fileName, caminhoArquivo } = (await req.json()) as {
      sharepointItemId?: string;
      fileId?: string;
      fileName?: string;
      caminhoArquivo?: string;
    };
    if (!sharepointItemId || !fileId) {
      return jsonResponse({ erro: "sharepointItemId e fileId são obrigatórios." }, 400);
    }

    const { data: record, error: dbError } = await adminClient
      .from("disponibilidades_mirror")
      .select("sharepoint_item_id, caminho_pasta")
      .eq("sharepoint_item_id", sharepointItemId)
      .is("deleted_at", null)
      .maybeSingle();

    if (dbError || !record) {
      return jsonResponse({ erro: "Disponibilidade não encontrada." }, 404);
    }

    const endpoint = Deno.env.get("POWER_AUTOMATE_FILES_URL");
    if (!endpoint) {
      return jsonResponse({ erro: "Secret POWER_AUTOMATE_FILES_URL não configurado no Supabase." }, 500);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    let paResponse: Response;
    let rawText = "";
    try {
      paResponse = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acao: "obter_arquivo",
          sharepointItemId: record.sharepoint_item_id,
          caminhoPasta: record.caminho_pasta,
          fileId,
          caminhoArquivo: caminhoArquivo ?? `${record.caminho_pasta.replace(/\/$/, "")}/${fileName ?? ""}`,
        }),
        signal: controller.signal,
      });
      rawText = await paResponse.text();
    } finally {
      clearTimeout(timer);
    }

    if (!paResponse.ok) {
      await adminClient.from("integration_logs").insert({
        flow_name: "PA_DISPONIBILIDADE_ARQUIVOS",
        operation: "obter_arquivo",
        request_id: requestId,
        sharepoint_item_id: record.sharepoint_item_id,
        http_status: paResponse.status,
        success: false,
        error_message: `Power Automate retornou HTTP ${paResponse.status}`,
        duration_ms: Date.now() - startedAt,
        metadata: { fileId },
      });
      return jsonResponse({ erro: `Fluxo de arquivos retornou HTTP ${paResponse.status}.` }, 502);
    }

    let parsed: Record<string, unknown> = {};
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
    }

    const resolvedName = String(parsed.fileName ?? fileName ?? "documento").trim();
    const sharepointUrl = typeof parsed.sharepointUrl === "string" ? parsed.sharepointUrl.trim() : "";

    let normalized: Record<string, unknown>;
    if (parsed.mode === "sharepoint_url" && sharepointUrl) {
      normalized = {
        sucesso: true,
        mode: "sharepoint_url",
        fileName: resolvedName,
        contentType: String(parsed.contentType ?? inferMimeFromName(resolvedName)),
        sharepointUrl,
      };
    } else {
      const contentBase64 = String(parsed.contentBase64 ?? parsed["$content"] ?? "").trim();
      const rawContentType = String(parsed.contentType ?? parsed["$content-type"] ?? "").trim();
      const contentType =
        rawContentType && rawContentType !== "application/octet-stream"
          ? rawContentType
          : inferMimeFromName(resolvedName);

      if (!contentBase64) {
        return jsonResponse({ erro: "O fluxo não retornou o conteúdo do arquivo." }, 502);
      }

      normalized = {
        sucesso: true,
        mode: "base64",
        fileName: resolvedName,
        contentType,
        contentBase64,
      };
    }

    // Log estritamente sanitizado (ZERO Base64)
    await adminClient.from("integration_logs").insert({
      flow_name: "PA_DISPONIBILIDADE_ARQUIVOS",
      operation: "obter_arquivo",
      request_id: requestId,
      sharepoint_item_id: record.sharepoint_item_id,
      http_status: paResponse.status,
      success: true,
      duration_ms: Date.now() - startedAt,
      metadata: { fileId, mode: normalized.mode },
    });

    return jsonResponse(normalized);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao obter conteúdo do arquivo.";
    try {
      await adminClient.from("integration_logs").insert({
        flow_name: "PA_DISPONIBILIDADE_ARQUIVOS",
        operation: "obter_arquivo",
        request_id: requestId,
        success: false,
        error_message: message.slice(0, 500),
        duration_ms: Date.now() - startedAt,
      });
    } catch {
      // ignore
    }
    return jsonResponse({ erro: message }, 500);
  }
});
