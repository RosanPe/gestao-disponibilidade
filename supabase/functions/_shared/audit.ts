import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const FORBIDDEN_KEYS = new Set([
  "contentbase64",
  "base64",
  "arquivos",
  "filecontent",
  "authorization",
  "sig",
  "apikey",
  "password",
]);

/** Remove campos binários, Base64 e segredos antes de gravar em logs. */
export function sanitizeForLog(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) {
      result[key] = "[REDACTED]";
    } else if (typeof value === "string" && value.length > 500) {
      result[key] = `${value.slice(0, 200)}… [truncated]`;
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      result[key] = sanitizeForLog(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

export async function recordAuditLog(
  adminClient: SupabaseClient,
  entry: {
    actorId?: string | null;
    actorEmail?: string | null;
    actorRole?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    sharepointItemId?: string | null;
    protocolo?: string | null;
    reason?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await adminClient.from("audit_logs").insert({
    actor_id: entry.actorId ?? null,
    actor_email: entry.actorEmail ?? null,
    actor_role: entry.actorRole ?? null,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    sharepoint_item_id: entry.sharepointItemId ?? null,
    protocolo: entry.protocolo ?? null,
    reason: entry.reason ?? null,
    metadata: sanitizeForLog(entry.metadata ?? {}),
  });
}

export async function recordIntegrationLog(
  adminClient: SupabaseClient,
  entry: {
    flowName: "PA_DISPONIBILIDADE_REGISTRAR" | "PA_DISPONIBILIDADE_ARQUIVOS" | "PA_DISPONIBILIDADE_EXCLUIR";
    operation: string;
    requestId?: string | null;
    sharepointItemId?: string | null;
    httpStatus?: number | null;
    success: boolean;
    errorMessage?: string | null;
    durationMs?: number | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await adminClient.from("integration_logs").insert({
    flow_name: entry.flowName,
    operation: entry.operation,
    request_id: entry.requestId ?? null,
    sharepoint_item_id: entry.sharepointItemId ?? null,
    http_status: entry.httpStatus ?? null,
    success: entry.success,
    error_message: entry.errorMessage ? entry.errorMessage.slice(0, 500) : null,
    duration_ms: entry.durationMs ?? null,
    metadata: sanitizeForLog(entry.metadata ?? {}),
  });
}
