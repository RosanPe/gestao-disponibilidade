import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireCorporateUser } from "../_shared/auth.ts";

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await requireCorporateUser(req);
  if ("error" in auth) return auth.error;

  const [{ data: dispRows, error: dispErr }, { data: loteItens }, { data: pagamentos }] = await Promise.all([
    auth.adminClient
      .from("disponibilidades_mirror")
      .select("empresa, contrato, status, valor_solicitado, valor_aprovado, data_inicio")
      .is("deleted_at", null),
    auth.adminClient.from("lote_itens").select("valor_incluido"),
    auth.adminClient.from("pagamentos").select("valor_pago, status"),
  ]);

  if (dispErr) return jsonResponse({ erro: dispErr.message }, 500);

  const rows = dispRows ?? [];
  const totalValorSolicitado = rows.reduce((acc, r) => acc + Number(r.valor_solicitado ?? 0), 0);
  const totalValorAprovado = rows.reduce((acc, r) => acc + Number(r.valor_aprovado ?? 0), 0);
  const totalValorEmLotes = (loteItens ?? []).reduce((acc, r) => acc + Number(r.valor_incluido ?? 0), 0);
  const totalValorPago = (pagamentos ?? [])
    .filter((p) => p.status === "Pago")
    .reduce((acc, p) => acc + Number(p.valor_pago ?? 0), 0);

  return jsonResponse({
    kpis: {
      total: rows.length,
      pendentes: rows.filter((r) => r.status === "Pendente").length,
      emAnalise: rows.filter((r) => r.status === "Em análise").length,
      aprovadas: rows.filter((r) => r.status === "Aprovada").length,
      reprovadas: rows.filter((r) => r.status === "Reprovada").length,
      valorSolicitado: totalValorSolicitado,
      valorAprovado: totalValorAprovado,
      valorEmLotes: totalValorEmLotes,
      valorPago: totalValorPago,
      saldoPendente: Math.max(0, totalValorAprovado - totalValorPago),
    },
    fonte: "disponibilidades_mirror",
  });
});
