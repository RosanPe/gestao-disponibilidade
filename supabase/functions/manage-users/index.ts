// Edge Function autocontida — Gerenciamento de usuários corporativos e perfis.
// Restrita exclusivamente ao perfil ADMIN.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

type AppRole = "ADMIN" | "GESTOR" | "ANALISTA" | "FINANCEIRO" | "CONSULTA";
const VALID_ROLES: AppRole[] = ["ADMIN", "GESTOR", "ANALISTA", "FINANCEIRO", "CONSULTA"];
const SETTINGS_ALLOWED_EMAIL = "pedro.rosan@energisa.com.br";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return jsonResponse({ erro: "Configuração Supabase ausente." }, 500);

  const adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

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

    const { data: actorProfile } = await adminClient
      .from("profiles")
      .select("id, email, active")
      .eq("id", userData.user.id)
      .maybeSingle();
    if (!actorProfile || !actorProfile.active) {
      return jsonResponse({ erro: "Usuário não autorizado ou inativo." }, 403);
    }

    const { data: actorRoles } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", actorProfile.id);
    const isAdmin = (actorRoles ?? []).some((r) => r.role === "ADMIN");
    const isAllowedOwner = actorProfile.email.toLowerCase() === SETTINGS_ALLOWED_EMAIL;
    if (!isAdmin || !isAllowedOwner) {
      return jsonResponse(
        { erro: "Acesso restrito exclusivamente ao administrador autorizado de configurações." },
        403,
      );
    }

    const listUsers = async () => {
      const [{ data: authorized }, { data: profiles }, { data: roles }] = await Promise.all([
        adminClient.from("authorized_users").select("*").order("created_at", { ascending: false }),
        adminClient.from("profiles").select("id, email, full_name, active"),
        adminClient.from("user_roles").select("user_id, role"),
      ]);

      const roleByUserId = new Map<string, AppRole>();
      for (const r of roles ?? []) {
        roleByUserId.set(r.user_id, r.role as AppRole);
      }

      const mergedByEmail = new Map<
        string,
        { id: string; email: string; full_name: string; default_role: AppRole; active: boolean }
      >();

      for (const au of authorized ?? []) {
        const email = String(au.email).toLowerCase();
        mergedByEmail.set(email, {
          id: au.id,
          email,
          full_name: au.full_name,
          default_role: au.default_role as AppRole,
          active: Boolean(au.active),
        });
      }

      for (const p of profiles ?? []) {
        const email = String(p.email).toLowerCase();
        const role = roleByUserId.get(p.id) ?? mergedByEmail.get(email)?.default_role ?? "CONSULTA";
        mergedByEmail.set(email, {
          id: p.id,
          email,
          full_name: p.full_name,
          default_role: role,
          active: Boolean(p.active),
        });
      }

      return Array.from(mergedByEmail.values()).sort((a, b) => a.email.localeCompare(b.email));
    };

    if (req.method === "GET") {
      const users = await listUsers();
      return jsonResponse({ users });
    }

    if (req.method === "POST") {
      const body = (await req.json()) as {
        action?: "list" | "upsert";
        email?: string;
        fullName?: string;
        role?: AppRole;
        active?: boolean;
      };

      if (body.action === "list") {
        const users = await listUsers();
        return jsonResponse({ users });
      }

      const normalizedEmail = String(body.email ?? "").trim().toLowerCase();
      const role = body.role;
      const active = body.active !== undefined ? Boolean(body.active) : true;
      const fullName = String(body.fullName ?? "").trim() || normalizedEmail.split("@")[0];

      if (!normalizedEmail.endsWith(`@${allowedDomain}`) || !role || !VALID_ROLES.includes(role)) {
        return jsonResponse({ erro: `Informe e-mail @${allowedDomain} e perfil válido.` }, 400);
      }

      const { data: upsertedAuth, error: upsertError } = await adminClient
        .from("authorized_users")
        .upsert(
          {
            email: normalizedEmail,
            full_name: fullName,
            default_role: role,
            active,
            invited_by: actorProfile.id,
          },
          { onConflict: "email" },
        )
        .select()
        .single();

      if (upsertError) {
        return jsonResponse({ erro: upsertError.message }, 500);
      }

      // Se o colaborador já fez login anteriormente, sincroniza imediatamente profile e user_roles
      const { data: existingProfile } = await adminClient
        .from("profiles")
        .select("id")
        .eq("email", normalizedEmail)
        .maybeSingle();

      if (existingProfile) {
        await adminClient
          .from("profiles")
          .update({ full_name: fullName, active })
          .eq("id", existingProfile.id);

        await adminClient.from("user_roles").delete().eq("user_id", existingProfile.id);
        await adminClient.from("user_roles").insert({
          user_id: existingProfile.id,
          role,
          assigned_by: actorProfile.id,
        });
      }

      await adminClient.from("audit_logs").insert({
        actor_id: actorProfile.id,
        actor_email: actorProfile.email,
        actor_role: "ADMIN",
        action: "UPSERT_AUTHORIZED_USER",
        entity_type: "authorized_users",
        entity_id: upsertedAuth.id,
        metadata: { targetEmail: normalizedEmail, role, active },
      });

      const users = await listUsers();
      return jsonResponse({ sucesso: true, user: upsertedAuth, users });
    }

    return jsonResponse({ erro: "Método não permitido." }, 405);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao gerenciar usuários.";
    return jsonResponse({ erro: message }, 500);
  }
});
