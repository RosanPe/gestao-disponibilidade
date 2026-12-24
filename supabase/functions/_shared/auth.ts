import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { corsHeaders } from "./cors.ts";

export type AppRole = "ADMIN" | "GESTOR" | "ANALISTA" | "FINANCEIRO" | "CONSULTA";

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  roles: AppRole[];
}

export function createAdminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    throw new Error("Variáveis SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausentes.");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getAllowedDomain(): string {
  return (Deno.env.get("ALLOWED_EMAIL_DOMAIN") ?? "energisa.com.br").toLowerCase();
}

export async function requireCorporateUser(
  req: Request,
  allowedRoles?: AppRole[],
): Promise<{ user: AuthenticatedUser; adminClient: SupabaseClient } | { error: Response }> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return {
      error: new Response(JSON.stringify({ erro: "Token de autenticação ausente." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }),
    };
  }

  const jwt = authHeader.replace("Bearer ", "").trim();
  const adminClient = createAdminClient();
  const { data: userData, error: userError } = await adminClient.auth.getUser(jwt);

  if (userError || !userData.user?.email) {
    return {
      error: new Response(JSON.stringify({ erro: "Sessão inválida ou expirada." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }),
    };
  }

  const email = userData.user.email.toLowerCase();
  const allowedDomain = getAllowedDomain();
  if (!email.endsWith(`@${allowedDomain}`)) {
    return {
      error: new Response(JSON.stringify({ erro: `Domínio não autorizado. Utilize @${allowedDomain}.` }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }),
    };
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id, email, full_name, active")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (profileError || !profile || !profile.active) {
    return {
      error: new Response(JSON.stringify({ erro: "Usuário não autorizado ou inativo." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }),
    };
  }

  const { data: roleRows, error: rolesError } = await adminClient
    .from("user_roles")
    .select("role")
    .eq("user_id", profile.id);

  if (rolesError) {
    return {
      error: new Response(JSON.stringify({ erro: "Falha ao validar permissões." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }),
    };
  }

  const roles = (roleRows ?? []).map((r) => r.role as AppRole);
  if (allowedRoles && !allowedRoles.some((role) => roles.includes(role))) {
    return {
      error: new Response(JSON.stringify({ erro: "Perfil sem permissão para executar esta operação." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }),
    };
  }

  return {
    user: {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      roles,
    },
    adminClient,
  };
}
