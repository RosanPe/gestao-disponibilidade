// Edge Function autocontida — Validação administrativa e alteração de status.
// Requer JWT de usuário corporativo ativo @energisa.com.br.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

type AppRole = "ADMIN" | "GESTOR" | "ANALISTA" | "FINANCEIRO" | "CONSULTA";

const ACTION_TO_STATUS: Record<string, string> = {
  Aprovar: "Aprovada",
  Reprovar: "Reprovada",
  "Marcar como Paga": "Paga",
  "Retornar para Pendente": "Pendente",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function createAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    throw new Error("Variáveis SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausentes.");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getAllowedDomain(): string {
  return (Deno.env.get("ALLOWED_EMAIL_DOMAIN") ?? "energisa.com.br").toLowerCase();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ erro: "Método não permitido." }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ erro: "Token de autenticação ausente." }, 401);
    }

    const adminClient = createAdminClient();
    const jwt = authHeader.replace("Bearer ", "").trim();
    const { data: userData, error: userError } = await adminClient.auth.getUser(jwt);
    if (userError || !userData.user?.email) {
      return jsonResponse({ erro: "Sessão inválida ou expirada." }, 401);
    }

    const email = userData.user.email.toLowerCase();
    const allowedDomain = getAllowedDomain();
    if (!email.endsWith(`@${allowedDomain}`)) {
      return jsonResponse({ erro: `Domínio não autorizado. Utilize @${allowedDomain}.` }, 403);
    }

    const { data: profile } = await adminClient
      .from("profiles")
      .select("id, email, full_name, active")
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

    const { sharepointItemId, acao, parecer, valorAprovado, syncSharePoint } = (await req.json()) as {
      sharepointItemId?: string;
      acao?: string;
      parecer?: string;
      valorAprovado?: number;
      syncSharePoint?: boolean;
    };

    if (!sharepointItemId || !acao || !ACTION_TO_STATUS[acao] || String(parecer ?? "").trim().length < 5) {
      return jsonResponse({ erro: "Dados de validação inválidos (informe parecer com mínimo 5 caracteres)." }, 400);
    }

    const allowedForAction: AppRole[] =
      acao === "Marcar como Paga"
        ? ["ADMIN", "GESTOR", "ANALISTA", "FINANCEIRO"]
        : ["ADMIN", "GESTOR", "ANALISTA"];

    if (!allowedForAction.some((r) => roles.includes(r))) {
      return jsonResponse({ erro: "Seu perfil não tem permissão para executar esta ação." }, 403);
    }

    const novoStatus = ACTION_TO_STATUS[acao];
    const { data: current, error: fetchError } = await adminClient
      .from("disponibilidades_mirror")
      .select("id, sharepoint_item_id, protocolo, status, valor_solicitado, valor_aprovado")
      .eq("sharepoint_item_id", sharepointItemId)
      .is("deleted_at", null)
      .maybeSingle();

    if (fetchError || !current) {
      return jsonResponse({ erro: "Disponibilidade não encontrada no banco espelho." }, 404);
    }

    // Extensão compatível opcional do Fluxo 01 para atualizar status no SharePoint
    if (syncSharePoint) {
      const endpoint = Deno.env.get("POWER_AUTOMATE_CREATE_URL");
      if (endpoint) {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            acao: "atualizar_status",
            sharepointItemId,
            status: novoStatus,
            parecer: String(parecer).trim(),
            valorAprovado: valorAprovado !== undefined ? Number(valorAprovado).toFixed(2) : undefined,
          }),
        });
        if (!res.ok) {
          return jsonResponse({ erro: `Falha ao sincronizar status no SharePoint (HTTP ${res.status}).` }, 502);
        }
      }
    }

    const resolvedValorAprovado =
      acao === "Aprovar"
        ? (valorAprovado ?? current.valor_solicitado)
        : acao === "Marcar como Paga"
          ? (current.valor_aprovado ?? valorAprovado ?? current.valor_solicitado)
          : null;

    const { error: valError } = await adminClient.from("validacoes").insert({
      disponibilidade_id: current.id,
      sharepoint_item_id: current.sharepoint_item_id,
      acao,
      status_anterior: current.status,
      status_novo: novoStatus,
      valor_aprovado: resolvedValorAprovado,
      parecer: String(parecer).trim(),
      validated_by: profile.id,
    });

    if (valError) {
      return jsonResponse({ erro: `Falha ao registrar validação: ${valError.message}` }, 500);
    }

    const { error: updateError } = await adminClient
      .from("disponibilidades_mirror")
      .update({
        status: novoStatus,
        valor_aprovado: resolvedValorAprovado,
      })
      .eq("id", current.id);

    if (updateError) {
      return jsonResponse({ erro: `Falha ao atualizar espelho: ${updateError.message}` }, 500);
    }

    await adminClient.from("audit_logs").insert({
      actor_id: profile.id,
      actor_email: profile.email,
      actor_role: roles[0] ?? "ANALISTA",
      action: "VALIDATE_AVAILABILITY",
      entity_type: "disponibilidade",
      entity_id: current.id,
      sharepoint_item_id: current.sharepoint_item_id,
      protocolo: current.protocolo,
      reason: String(parecer).trim(),
      metadata: { acao, statusAnterior: current.status, statusNovo: novoStatus, valorAprovado: resolvedValorAprovado },
    });

    return jsonResponse({ sucesso: true, status: novoStatus, valorAprovado: resolvedValorAprovado });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro interno ao registrar validação.";
    return jsonResponse({ erro: message }, 500);
  }
});
