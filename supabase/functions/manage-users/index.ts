import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { getAllowedDomain, requireCorporateUser, type AppRole } from "../_shared/auth.ts";
import { recordAuditLog } from "../_shared/audit.ts";

const VALID_ROLES: AppRole[] = ["ADMIN", "GESTOR", "ANALISTA", "FINANCEIRO", "CONSULTA"];

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await requireCorporateUser(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;

  if (req.method === "GET") {
    const { data, error } = await auth.adminClient
      .from("authorized_users")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) return jsonResponse({ erro: error.message }, 500);
    return jsonResponse({ users: data ?? [] });
  }

  if (req.method === "POST") {
    const { email, fullName, role } = (await req.json()) as {
      email?: string;
      fullName?: string;
      role?: AppRole;
    };

    const normalizedEmail = String(email ?? "").trim().toLowerCase();
    const allowedDomain = getAllowedDomain();
    if (!normalizedEmail.endsWith(`@${allowedDomain}`) || !role || !VALID_ROLES.includes(role)) {
      return jsonResponse({ erro: `Informe e-mail @${allowedDomain} e perfil válido.` }, 400);
    }

    const { data, error } = await auth.adminClient
      .from("authorized_users")
      .upsert(
        {
          email: normalizedEmail,
          full_name: String(fullName ?? normalizedEmail.split("@")[0]).trim(),
          default_role: role,
          active: true,
          invited_by: auth.user.id,
        },
        { onConflict: "email" },
      )
      .select()
      .single();

    if (error) return jsonResponse({ erro: error.message }, 500);

    await recordAuditLog(auth.adminClient, {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: "ADMIN",
      action: "UPSERT_AUTHORIZED_USER",
      entityType: "authorized_users",
      entityId: data.id,
      metadata: { targetEmail: normalizedEmail, role },
    });

    return jsonResponse({ user: data });
  }

  return jsonResponse({ erro: "Método não permitido." }, 405);
});
