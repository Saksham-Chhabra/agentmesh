import crypto from "node:crypto";
import type { AuditLogEntry } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface AuditRow {
  id: string;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  status: "success" | "failure" | "denied";
  ip_address: string | null;
  user_agent: string | null;
  metadata_json: string;
  created_at: string;
}

const REDACTED_KEYS = /(password|token|secret|apikey|api_key|authorization|cookie|hash)/i;

function sanitizeMetadata(input: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!input) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (REDACTED_KEYS.test(key)) {
      out[key] = "[REDACTED]";
    } else if (typeof value === "string" || typeof value === "number" || typeof value === "boolean" || value === null) {
      out[key] = value;
    } else if (Array.isArray(value)) {
      out[key] = value.slice(0, 20).map((item) => (typeof item === "string" ? item : String(item)));
    }
  }
  return out;
}

export class AuditRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public record(entry: {
    actorUserId: string | null;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    status: "success" | "failure" | "denied";
    ipAddress?: string | null;
    userAgent?: string | null;
    metadata?: Record<string, unknown>;
  }): AuditLogEntry {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const metadata = sanitizeMetadata(entry.metadata);

    this.db.raw
      .prepare(
        `INSERT INTO audit_logs
         (id, actor_user_id, action, resource_type, resource_id, status, ip_address, user_agent, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        entry.actorUserId,
        entry.action,
        entry.resourceType,
        entry.resourceId ?? null,
        entry.status,
        entry.ipAddress ?? null,
        entry.userAgent ?? null,
        JSON.stringify(metadata),
        createdAt,
      );

    return {
      id,
      actorUserId: entry.actorUserId,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId ?? null,
      status: entry.status,
      ipAddress: entry.ipAddress ?? null,
      userAgent: entry.userAgent ?? null,
      metadata,
      createdAt,
    };
  }

  public list(limit: number, offset: number, action?: string): { items: AuditLogEntry[]; total: number } {
    const whereClause = action ? "WHERE action = ?" : "";
    const params = action ? [action, limit, offset] : [limit, offset];
    const rows = this.db.raw
      .prepare(`SELECT * FROM audit_logs ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .all<AuditRow>(...params);
    const totalRow = action
      ? this.db.raw.prepare("SELECT COUNT(*) AS count FROM audit_logs WHERE action = ?").get<{ count: number }>(action)
      : this.db.raw.prepare("SELECT COUNT(*) AS count FROM audit_logs").get<{ count: number }>();

    return {
      items: rows.map((row) => ({
        id: row.id,
        actorUserId: row.actor_user_id,
        action: row.action,
        resourceType: row.resource_type,
        resourceId: row.resource_id,
        status: row.status,
        ipAddress: row.ip_address,
        userAgent: row.user_agent,
        metadata: JSON.parse(row.metadata_json) as Record<string, unknown>,
        createdAt: row.created_at,
      })),
      total: Number(totalRow?.count ?? 0),
    };
  }
}
