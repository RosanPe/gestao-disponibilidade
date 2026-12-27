// Edge Function autocontida — Fluxo 03 (Exclusão idempotente protegida).
// Secret obrigatório: POWER_AUTOMATE_DELETE_URL.
// Restrita a ADMIN e GESTOR; bloqueia exclusão física se houver vínculo com lote/pagamento ativo.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

type AppRole = "ADMIN" | "GESTOR" | "ANALISTA" | "FINANCEIRO" | "CONSULTA";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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
      .select("id, email, active")
      .eq("id", userData.user.id)
      .maybeSingle();
    if (!profile || !profile.active) {
      return jsonResponse({ erro: "Usuário não autorizado ou inativo." }, 403);
    }

    const { data: roleRows } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", profile.id);
    const roles = (roleRows ?? []).map((r) => r.role as AppRole);

    if (!roles.includes("ADMIN") && !roles.includes("GESTOR")) {
      return jsonResponse({ erro: "Apenas ADMIN e GESTOR podem excluir disponibilidades." }, 403);
    }

    const { sharepointItemId, justificativa } = (await req.json()) as {
      sharepointItemId?: string;
      justificativa?: string;
    };

    const reason = String(justificativa ?? "").trim();
    if (!sharepointItemId || reason.length < 10) {
      return jsonResponse(
        { erro: "Identificador e justificativa (mínimo 10 caracteres) são obrigatórios." },
        400,
      );
    }

    const { data: record, error: dbError } = await adminClient
      .from("disponibilidades_mirror")
      .select("id, sharepoint_item_id, protocolo, caminho_pasta, deleted_at")
      .eq("sharepoint_item_id", sharepointItemId)
      .maybeSingle();

    if (dbError || !record) {
      return jsonResponse({ erro: "Registro não encontrado no banco espelho." }, 404);
    }

    if (record.deleted_at) {
      return jsonResponse({ sucesso: true, jaExcluido: true, mensagem: "Registro já marcado como excluído." });
    }

    // Proteção financeira: bloqueia exclusão física se vinculado a lote ou pagamento ativo
    const [{ count: loteCount }, { count: paymentCount }] = await Promise.all([
      adminClient
        .from("lote_itens")
        .select("id", { count: "exact", head: true })
        .eq("sharepoint_item_id", sharepointItemId),
      adminClient
        .from("pagamentos")
        .select("id", { count: "exact", head: true })
        .eq("sharepoint_item_id", sharepointItemId)
        .neq("status", "Cancelado"),
    ]);

    if ((loteCount ?? 0) > 0 || (paymentCount ?? 0) > 0) {
      await adminClient.from("audit_logs").insert({
        actor_id: profile.id,
        actor_email: profile.email,
        actor_role: roles[0] ?? "GESTOR",
        action: "DELETE_BLOCKED_FINANCIAL_LINK",
        entity_type: "disponibilidade",
        entity_id: record.id,
        sharepoint_item_id: record.sharepoint_item_id,
        protocolo: record.protocolo,
        reason,
        metadata: { loteCount: loteCount ?? 0, paymentCount: paymentCount ?? 0 },
      });

      return jsonResponse(
        {
          erro: "Exclusão física bloqueada: registro possui vínculo com lote financeiro ou pagamento ativo. Utilize cancelamento/arquivamento.",
          codigo: "FINANCIAL_LINK_EXISTS",
        },
        409,
      );
    }

    const endpoint = Deno.env.get("POWER_AUTOMATE_DELETE_URL");
    if (!endpoint) {
      return jsonResponse({ erro: "Secret POWER_AUTOMATE_DELETE_URL não configurado no Supabase." }, 500);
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
          sharepointItemId: record.sharepoint_item_id,
          caminhoPasta: record.caminho_pasta,
          justificativa: reason,
          requestId,
        }),
        signal: controller.signal,
      });
      rawText = await paResponse.text();
    } finally {
      clearTimeout(timer);
    }

    if (!paResponse.ok) {
      await adminClient.from("integration_logs").insert({
        flow_name: "PA_DISPONIBILIDADE_EXCLUIR",
        operation: "delete",
        request_id: requestId,
        sharepoint_item_id: record.sharepoint_item_id,
        http_status: paResponse.status,
        success: false,
        error_message: `Power Automate retornou HTTP ${paResponse.status}`,
        duration_ms: Date.now() - startedAt,
      });
      return jsonResponse({ erro: `Fluxo de exclusão retornou HTTP ${paResponse.status}.` }, 502);
    }

    let parsed: Record<string, unknown> = {};
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
    }

    const deletedAt = new Date().toISOString();
    const { error: updateError } = await adminClient
      .from("disponibilidades_mirror")
      .update({
        deleted_at: deletedAt,
        deleted_by: profile.id,
        deletion_reason: reason,
      })
      .eq("id", record.id);

    if (updateError) {
      return jsonResponse(
        { erro: `Excluído no SharePoint, mas falha ao marcar espelho: ${updateError.message}` },
        500,
      );
    }

    await adminClient.from("integration_logs").insert({
      flow_name: "PA_DISPONIBILIDADE_EXCLUIR",
      operation: "delete",
      request_id: requestId,
      sharepoint_item_id: record.sharepoint_item_id,
      http_status: paResponse.status,
      success: true,
      duration_ms: Date.now() - startedAt,
      metadata: { jaRemovido: Boolean(parsed.jaRemovido) },
    });

    await adminClient.from("audit_logs").insert({
      actor_id: profile.id,
      actor_email: profile.email,
      actor_role: roles[0] ?? "GESTOR",
      action: "DELETE_AVAILABILITY",
      entity_type: "disponibilidade",
      entity_id: record.id,
      sharepoint_item_id: record.sharepoint_item_id,
      protocolo: record.protocolo,
      reason,
      metadata: { softDelete: true, auditoriaPreservada: true },
    });

    return jsonResponse({ sucesso: true, requestId, deletedAt });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao excluir disponibilidade.";
    try {
      await adminClient.from("integration_logs").insert({
        flow_name: "PA_DISPONIBILIDADE_EXCLUIR",
        operation: "delete",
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
