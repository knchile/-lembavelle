import "server-only";
import { db, schema, type Tx } from "@/db";
import { clientIp } from "@/lib/request";

export async function audit(
  entry: {
    actorId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    details?: Record<string, unknown>;
  },
  tx?: Tx,
) {
  let ip: string | undefined;
  try {
    ip = await clientIp();
  } catch {
    ip = undefined; // called outside a request (cron/scripts)
  }
  await (tx ?? db).insert(schema.auditLogs).values({
    actorId: entry.actorId ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    details: entry.details ?? null,
    ipAddress: ip,
  });
}
