import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireCorporateUser } from "../_shared/auth.ts";
import { recordAuditLog } from "../_shared/audit.ts";
import { invokeUpdateStatusExtension } from "../_shared/power-automate.ts";

const ACTION_TO_STATUS: Record<string, string> = {
  Aprovar: "Aprovada",
  Reprovar: "Reprovada",
  "Marcar como Paga": "Paga",
  "Retornar para Pendente": "Pendente",
};

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonResponse({ erro: "Método não permitido." }, 405);

  const auth = await requireCorporateUser(req, ["ADMIN", "GESTOR", "ANALISTA"]);
  if ("error" in auth) return auth.error;

  const { sharepointItemId, acao, parecer, valorAprovado, syncSharePoint } = (await req.json()) as {
    sharepointItemId?: string;
    acao?: string;
    parecer?: string;
    valorAprovado?: number;
    syncSharePoint?: boolean;
  };

  if (!sharepointItemId || !acao || !ACTION_TO_STATUS[acao] || String(parecer ?? "").trim().length < 5) {
    return jsonResponse({ erro: "Dados de validação inválidos." }, 400);
  }

  const novoStatus = ACTION_TO_STATUS[acao];
  const { data: current, error: fetchError } = await auth.adminClient
    .from("disponibilidades_mirror")
    .select("id, sharepoint_item_id, protocolo, status, valor_solicitado, valor_aprovado")
    .eq("sharepoint_item_id", sharepointItemId)
    .is("deleted_at", null)
    .maybeSingle();

  if (fetchError || !current) return jsonResponse({ erro: "Disponibilidade não encontrada." }, 404);

  // Extensão compatível opcional do Fluxo 01 para atualizar status no SharePoint
  if (syncSharePoint) {
    await invokeUpdateStatusExtension({
      acao: "atualizar_status",
      sharepointItemId,
      status: novoStatus,
      parecer: String(parecer).trim(),
      valorAprovado: valorAprovado !== undefined ? Number(valorAprovado).toFixed(2) : undefined,
    });
  }

  const resolvedValorAprovado =
    acao === "Aprovar"
      ? (valorAprovado ?? current.valor_solicitado)
      : acao === "Marcar como Paga"
        ? (current.valor_aprovado ?? valorAprovado ?? current.valor_solicitado)
        : null;

  await auth.adminClient.from("validacoes").insert({
    disponibilidade_id: current.id,
    sharepoint_item_id: current.sharepoint_item_id,
    acao,
    status_anterior: current.status,
    status_novo: novoStatus,
    valor_aprovado: resolvedValorAprovado,
    parecer: String(parecer).trim(),
    validated_by: auth.user.id,
  });

  await auth.adminClient
    .from("disponibilidades_mirror")
    .update({
      status: novoStatus,
      valor_aprovado: resolvedValorAprovado,
    })
    .eq("id", current.id);

  await recordAuditLog(auth.adminClient, {
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.roles[0] ?? "ANALISTA",
    action: "VALIDATE_AVAILABILITY",
    entityType: "disponibilidade",
    entityId: current.id,
    sharepointItemId: current.sharepoint_item_id,
    protocolo: current.protocolo,
    reason: String(parecer).trim(),
    metadata: { acao, statusAnterior: current.status, statusNovo: novoStatus },
  });

  return jsonResponse({ sucesso: true, status: novoStatus });
});
