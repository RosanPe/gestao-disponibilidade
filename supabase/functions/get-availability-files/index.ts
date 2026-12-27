// Edge Function autocontida — Fluxo 02 (listar_arquivos sob demanda).
// Secret obrigatório: POWER_AUTOMATE_FILES_URL.
// Aceita tanto `{ sucesso, arquivos }` quanto o array bruto retornado pela ação `List folder` do SharePoint.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

interface NormalizedFile {
  fileId: string;
  fileName: string;
  contentType: string;
  fileSize: number;
  fileExtension: string;
  caminhoArquivo: string;
}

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
    txt: "text/plain",
    csv: "text/csv",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    xls: "application/vnd.ms-excel",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    doc: "application/msword",
  };
  return map[ext] ?? "application/octet-stream";
}

function normalizeFileEntry(raw: unknown, defaultFolder: string): NormalizedFile | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  // Ignora subpastas retornadas pelo SharePoint `List folder`
  if (obj.IsFolder === true || obj.isFolder === true) return null;

  const fileName = String(obj.fileName ?? obj.DisplayName ?? obj.Name ?? "").trim();
  if (!fileName) return null;

  const fileId = String(obj.fileId ?? obj.Id ?? obj.UniqueId ?? obj.Path ?? fileName).trim();
  const ext = String(
    obj.fileExtension ?? (fileName.includes(".") ? fileName.split(".").pop() : ""),
  )
    .trim()
    .toLowerCase();
  const rawType = String(obj.contentType ?? obj.MediaType ?? "").trim();
  const contentType = rawType || inferMimeFromName(fileName);
  const fileSize = Number(obj.fileSize ?? obj.Size ?? 0) || 0;
  const rawPath = String(obj.caminhoArquivo ?? obj.Path ?? "").trim();
  const caminhoArquivo = rawPath || `${defaultFolder.replace(/\/$/, "")}/${fileName}`;

  return {
    fileId,
    fileName,
    contentType,
    fileSize,
    fileExtension: ext || "bin",
    caminhoArquivo,
  };
}

function normalizeFilesList(parsed: unknown, defaultFolder: string): NormalizedFile[] {
  let list: unknown[] = [];

  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.arquivos)) list = obj.arquivos;
    else if (Array.isArray(obj.value)) list = obj.value;
    else if (Array.isArray(obj.body)) list = obj.body;
    else if (obj.body && typeof obj.body === "object" && Array.isArray((obj.body as Record<string, unknown>).value)) {
      list = (obj.body as Record<string, unknown>).value as unknown[];
    }
  }

  return list
    .map((entry) => normalizeFileEntry(entry, defaultFolder))
    .filter((entry): entry is NormalizedFile => entry !== null);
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

    const { sharepointItemId } = (await req.json()) as { sharepointItemId?: string };
    if (!sharepointItemId) return jsonResponse({ erro: "sharepointItemId obrigatório." }, 400);

    const { data: record, error: dbError } = await adminClient
      .from("disponibilidades_mirror")
      .select("sharepoint_item_id, caminho_pasta")
      .eq("sharepoint_item_id", sharepointItemId)
      .is("deleted_at", null)
      .maybeSingle();

    if (dbError || !record) {
      return jsonResponse({ erro: "Disponibilidade não encontrada no espelho." }, 404);
    }

    const endpoint = Deno.env.get("POWER_AUTOMATE_FILES_URL");
    if (!endpoint) {
      return jsonResponse({ erro: "Secret POWER_AUTOMATE_FILES_URL não configurado no Supabase." }, 500);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    let paResponse: Response;
    let rawText = "";
    try {
      paResponse = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acao: "listar_arquivos",
          sharepointItemId: record.sharepoint_item_id,
          caminhoPasta: record.caminho_pasta,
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
        operation: "listar_arquivos",
        request_id: requestId,
        sharepoint_item_id: record.sharepoint_item_id,
        http_status: paResponse.status,
        success: false,
        error_message: `Power Automate retornou HTTP ${paResponse.status}`,
        duration_ms: Date.now() - startedAt,
      });
      return jsonResponse({ erro: `Fluxo de arquivos retornou HTTP ${paResponse.status}.` }, 502);
    }

    let parsed: unknown = [];
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = [];
      }
    }

    const arquivos = normalizeFilesList(parsed, record.caminho_pasta);

    await adminClient.from("integration_logs").insert({
      flow_name: "PA_DISPONIBILIDADE_ARQUIVOS",
      operation: "listar_arquivos",
      request_id: requestId,
      sharepoint_item_id: record.sharepoint_item_id,
      http_status: paResponse.status,
      success: true,
      duration_ms: Date.now() - startedAt,
      metadata: { totalArquivos: arquivos.length },
    });

    return jsonResponse({ sucesso: true, arquivos });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao listar documentos.";
    try {
      await adminClient.from("integration_logs").insert({
        flow_name: "PA_DISPONIBILIDADE_ARQUIVOS",
        operation: "listar_arquivos",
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
