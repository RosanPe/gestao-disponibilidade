import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireCorporateUser } from "../_shared/auth.ts";
import { recordIntegrationLog } from "../_shared/audit.ts";
import { invokeFilesFlow } from "../_shared/power-automate.ts";

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonResponse({ erro: "Método não permitido." }, 405);

  const auth = await requireCorporateUser(req);
  if ("error" in auth) return auth.error;

  const startedAt = Date.now();
  const requestId = crypto.randomUUID();

  try {
    const { sharepointItemId } = (await req.json()) as { sharepointItemId?: string };
    if (!sharepointItemId) return jsonResponse({ erro: "sharepointItemId obrigatório." }, 400);

    const { data: record, error: dbError } = await auth.adminClient
      .from("disponibilidades_mirror")
      .select("sharepoint_item_id, caminho_pasta")
      .eq("sharepoint_item_id", sharepointItemId)
      .is("deleted_at", null)
      .maybeSingle();

    if (dbError || !record) {
      return jsonResponse({ erro: "Disponibilidade não encontrada no espelho." }, 404);
    }

    const { status, data } = await invokeFilesFlow<{ sucesso: boolean; arquivos: unknown[] }>({
      acao: "listar_arquivos",
      sharepointItemId: record.sharepoint_item_id,
      caminhoPasta: record.caminho_pasta,
    });

    await recordIntegrationLog(auth.adminClient, {
      flowName: "PA_DISPONIBILIDADE_ARQUIVOS",
      operation: "listar_arquivos",
      requestId,
      sharepointItemId: record.sharepoint_item_id,
      httpStatus: status,
      success: true,
      durationMs: Date.now() - startedAt,
      metadata: { totalArquivos: Array.isArray(data.arquivos) ? data.arquivos.length : 0 },
    });

    return jsonResponse(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao listar documentos.";
    await recordIntegrationLog(auth.adminClient, {
      flowName: "PA_DISPONIBILIDADE_ARQUIVOS",
      operation: "listar_arquivos",
      requestId,
      success: false,
      errorMessage: message,
      durationMs: Date.now() - startedAt,
    });
    return jsonResponse({ erro: message }, 500);
  }
});
