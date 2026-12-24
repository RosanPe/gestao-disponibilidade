import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireCorporateUser } from "../_shared/auth.ts";
import { recordAuditLog, recordIntegrationLog } from "../_shared/audit.ts";
import { invokeDeleteFlow } from "../_shared/power-automate.ts";

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonResponse({ erro: "Método não permitido." }, 405);

  // Apenas ADMIN e GESTOR podem excluir
  const auth = await requireCorporateUser(req, ["ADMIN", "GESTOR"]);
  if ("error" in auth) return auth.error;

  const startedAt = Date.now();
  const requestId = crypto.randomUUID();

  try {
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

    const { data: record, error: dbError } = await auth.adminClient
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

    // Regra de proteção financeira: bloquear exclusão física se vinculado a lotes ou pagamentos
    const [{ count: loteCount }, { count: paymentCount }] = await Promise.all([
      auth.adminClient
        .from("lote_itens")
        .select("id", { count: "exact", head: true })
        .eq("sharepoint_item_id", sharepointItemId),
      auth.adminClient
        .from("pagamentos")
        .select("id", { count: "exact", head: true })
        .eq("sharepoint_item_id", sharepointItemId)
        .neq("status", "Cancelado"),
    ]);

    if ((loteCount ?? 0) > 0 || (paymentCount ?? 0) > 0) {
      await recordAuditLog(auth.adminClient, {
        actorId: auth.user.id,
        actorEmail: auth.user.email,
        actorRole: auth.user.roles[0] ?? "GESTOR",
        action: "DELETE_BLOCKED_FINANCIAL_LINK",
        entityType: "disponibilidade",
        entityId: record.id,
        sharepointItemId: record.sharepoint_item_id,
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

    const { status, data } = await invokeDeleteFlow({
      sharepointItemId: record.sharepoint_item_id,
      caminhoPasta: record.caminho_pasta,
      justificativa: reason,
      requestId,
    });

    // Soft-delete no espelho; auditoria preservada integralmente
    const { error: updateError } = await auth.adminClient
      .from("disponibilidades_mirror")
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: auth.user.id,
        deletion_reason: reason,
      })
      .eq("id", record.id);

    if (updateError) {
      return jsonResponse({ erro: `Excluído no SharePoint, mas falha ao marcar espelho: ${updateError.message}` }, 500);
    }

    await recordIntegrationLog(auth.adminClient, {
      flowName: "PA_DISPONIBILIDADE_EXCLUIR",
      operation: "delete",
      requestId,
      sharepointItemId: record.sharepoint_item_id,
      httpStatus: status,
      success: true,
      durationMs: Date.now() - startedAt,
      metadata: { jaRemovido: Boolean(data.jaRemovido) },
    });

    await recordAuditLog(auth.adminClient, {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.roles[0] ?? "GESTOR",
      action: "DELETE_AVAILABILITY",
      entityType: "disponibilidade",
      entityId: record.id,
      sharepointItemId: record.sharepoint_item_id,
      protocolo: record.protocolo,
      reason,
    });

    return jsonResponse({ sucesso: true, requestId, deletedAt: new Date().toISOString() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao excluir disponibilidade.";
    await recordIntegrationLog(auth.adminClient, {
      flowName: "PA_DISPONIBILIDADE_EXCLUIR",
      operation: "delete",
      requestId,
      success: false,
      errorMessage: message,
      durationMs: Date.now() - startedAt,
    });
    return jsonResponse({ erro: message }, 500);
  }
});
