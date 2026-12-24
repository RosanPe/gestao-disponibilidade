import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { createAdminClient } from "../_shared/auth.ts";
import { recordAuditLog, recordIntegrationLog } from "../_shared/audit.ts";
import { invokeCreateFlow, type CreateAvailabilityPayload } from "../_shared/power-automate.ts";

const EMPRESAS_PERMITIDAS = new Set([
  "(RE) ENERGISA",
  "SOLLUZ",
  "RENASCER",
  "MEGASUL",
  "B.TOBACE",
]);

const REGIONAIS_PERMITIDAS = new Set(["Oeste", "Leste", "Norte", "Sul", "Centro"]);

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

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonResponse({ erro: "Método não permitido." }, 405);

  const requestId = crypto.randomUUID();
  const startedAt = Date.now();
  const adminClient = createAdminClient();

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
    const dataInicio = String(body.dataInicio ?? "").trim();
    const dataFim = String(body.dataFim ?? "").trim();
    const valorSolicitado = normalizeDecimal(body.valorSolicitado);
    const justificativa = String(body.justificativa ?? "").trim();
    const rawArquivos = Array.isArray(body.arquivos) ? body.arquivos : [];

    const arquivos: CreateAvailabilityPayload["arquivos"] = rawArquivos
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

    const { status, data } = await invokeCreateFlow(payload);
    const rawData = (data ?? {}) as unknown as Record<string, unknown>;
    const rawId = rawData.sharepointItemId ?? rawData.itemId ?? rawData.id ?? rawData.ID;
    const hasRemoteId = rawId !== undefined && rawId !== null && String(rawId).trim().length > 0;
    const isHttpSuccess = status >= 200 && status < 300;

    if (!isHttpSuccess || (rawData.sucesso === false && !hasRemoteId)) {
      await recordIntegrationLog(adminClient, {
        flowName: "PA_DISPONIBILIDADE_REGISTRAR",
        operation: "create",
        requestId,
        httpStatus: status,
        success: false,
        errorMessage: "Fluxo 01 não retornou confirmação nem sharepointItemId.",
        durationMs: Date.now() - startedAt,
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
    const allowedStatuses = new Set(["Pendente", "Aprovada", "Reprovada", "Paga"]);
    const candidateStatus = String(rawData.status ?? "Pendente").trim();
    const spStatus = allowedStatuses.has(candidateStatus) ? candidateStatus : "Pendente";
    const syncStatus = hasRemoteId ? "synced" : "pending";

    // Espelhamento somente após confirmação no SharePoint (UPSERT sem arquivos/Base64)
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
      await recordIntegrationLog(adminClient, {
        flowName: "PA_DISPONIBILIDADE_REGISTRAR",
        operation: "mirror_upsert",
        requestId,
        sharepointItemId,
        httpStatus: status,
        success: false,
        errorMessage: mirrorError.message,
        durationMs: Date.now() - startedAt,
      });

      // NÃO induzir o usuário a reenviar: SharePoint já gravou o item oficial.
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

    await recordIntegrationLog(adminClient, {
      flowName: "PA_DISPONIBILIDADE_REGISTRAR",
      operation: "create",
      requestId,
      sharepointItemId,
      httpStatus: status,
      success: true,
      durationMs: Date.now() - startedAt,
      metadata: { protocolo, caminhoPasta, quantidadeArquivos: arquivos.length, syncStatus },
    });

    await recordAuditLog(adminClient, {
      actorEmail: "portal-publico",
      actorRole: "PUBLICO",
      action: "CREATE_AVAILABILITY",
      entityType: "disponibilidade",
      sharepointItemId,
      protocolo,
      metadata: { empresa, regional, obra, valorSolicitado },
    });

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
    await recordIntegrationLog(adminClient, {
      flowName: "PA_DISPONIBILIDADE_REGISTRAR",
      operation: "create",
      requestId,
      success: false,
      errorMessage: message,
      durationMs: Date.now() - startedAt,
    });
    return jsonResponse({ sucesso: false, erro: message }, 500);
  }
});
