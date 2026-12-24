import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireCorporateUser } from "../_shared/auth.ts";

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await requireCorporateUser(req);
  if ("error" in auth) return auth.error;

  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("pageSize") ?? 20)));
  const search = url.searchParams.get("search")?.trim();
  const empresa = url.searchParams.get("empresa")?.trim();
  const regional = url.searchParams.get("regional")?.trim();
  const obra = url.searchParams.get("obra")?.trim();
  const status = url.searchParams.get("status")?.trim();
  const dataInicio = url.searchParams.get("dataInicio")?.trim();
  const dataFim = url.searchParams.get("dataFim")?.trim();

  // Consulta exclusiva ao banco espelho (nunca consulta SharePoint direto)
  let query = auth.adminClient
    .from("disponibilidades_mirror")
    .select("*", { count: "exact" })
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (empresa) query = query.eq("empresa", empresa);
  if (regional) query = query.eq("regional", regional);
  if (obra) query = query.ilike("obra", `%${obra}%`);
  if (status) query = query.eq("status", status);
  if (dataInicio) query = query.gte("data_inicio", dataInicio);
  if (dataFim) query = query.lte("data_fim", dataFim);
  if (search) {
    const escaped = search.replace(/[%,()]/g, "");
    query = query.or(
      `protocolo.ilike.%${escaped}%,solicitante.ilike.%${escaped}%,empresa.ilike.%${escaped}%,regional.ilike.%${escaped}%,obra.ilike.%${escaped}%`,
    );
  }

  const { data, error, count } = await query;
  if (error) return jsonResponse({ erro: error.message }, 500);

  return jsonResponse({
    items: data ?? [],
    total: count ?? 0,
    page,
    pageSize,
  });
});
