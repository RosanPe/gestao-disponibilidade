import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireCorporateUser } from "../_shared/auth.ts";
import { recordIntegrationLog } from "../_shared/audit.ts";
import { invokeFilesFlow } from "../_shared/power-automate.ts";

// Importante: o conteúdo Base64 temporário retornado pelo Fluxo 02
// NUNCA deve ser salvo em tabelas ou logs do Supabase.
Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonResponse({ erro: "Método não permitido." }, 405);

  const auth = await requireCorporateUser(req);
  if ("error" in auth) return auth.error;

  const startedAt = Date.now();
  const requestId = crypto.randomUUID();

  try {
    const { sharepointItemId, fileId } = (await req.json()) as {
      sharepointItemId?: string;
      fileId?: string;
    };
    if (!sharepointItemId || !fileId) {
      return jsonResponse({ erro: "sharepointItemId e fileId são obrigatórios." }, 400);
    }

    const { data: record, error: dbError } = await auth.adminClient
      .from("disponibilidades_mirror")
      .select("sharepoint_item_id, caminho_pasta")
      .eq("sharepoint_item_id", sharepointItemId)
      .is("deleted_at", null)
      .maybeSingle();

    if (dbError || !record) {
      return jsonResponse({ erro: "Disponibilidade não encontrada." }, 404);
    }

    const { status, data } = await invokeFilesFlow<Record<string, unknown>>({
      acao: "obter_arquivo",
      sharepointItemId: record.sharepoint_item_id,
      caminhoPasta: record.caminho_pasta,
      fileId,
    });

    // Log estritamente sanitizado (sem Base64)
    await recordIntegrationLog(auth.adminClient, {
      flowName: "PA_DISPONIBILIDADE_ARQUIVOS",
      operation: "obter_arquivo",
      requestId,
      sharepointItemId: record.sharepoint_item_id,
      httpStatus: status,
      success: true,
      durationMs: Date.now() - startedAt,
      metadata: { fileId, mode: data.mode ?? "unknown" },
    });

    return jsonResponse(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao obter conteúdo do arquivo.";
    await recordIntegrationLog(auth.adminClient, {
      flowName: "PA_DISPONIBILIDADE_ARQUIVOS",
      operation: "obter_arquivo",
      requestId,
      success: false,
      errorMessage: message,
      durationMs: Date.now() - startedAt,
    });
    return jsonResponse({ erro: message }, 500);
  }
});
