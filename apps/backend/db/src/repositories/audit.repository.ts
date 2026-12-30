import crypto from "node:crypto";
import type { AuditLogEntry } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface AuditDoc {
  _id: string;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  status: "success" | "failure" | "denied";
  ip_address: string | null;
  user_agent: string | null;
  metadata: Record<string, unknown>;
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

  public async record(entry: {
    actorUserId: string | null;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    status: "success" | "failure" | "denied";
    ipAddress?: string | null;
    userAgent?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<AuditLogEntry> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const metadata = sanitizeMetadata(entry.metadata);

    const col = await this.db.col<AuditDoc>("audit_logs");
    await col.insertOne(
      {
        _id: id,
        actor_user_id: entry.actorUserId,
        action: entry.action,
        resource_type: entry.resourceType,
        resource_id: entry.resourceId ?? null,
        status: entry.status,
        ip_address: entry.ipAddress ?? null,
        user_agent: entry.userAgent ?? null,
        metadata,
        created_at: createdAt,
      },
      { session: this.db.session() },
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

  public async list(limit: number, offset: number, action?: string): Promise<{ items: AuditLogEntry[]; total: number }> {
    const col = await this.db.col<AuditDoc>("audit_logs");
    const filter = action ? { action } : {};
    const [docs, total] = await Promise.all([
      col
        .find(filter, { session: this.db.session() })
        .sort({ created_at: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
      col.countDocuments(filter, { session: this.db.session() }),
    ]);

    return {
      items: docs.map((doc) => ({
        id: doc._id,
        actorUserId: doc.actor_user_id,
        action: doc.action,
        resourceType: doc.resource_type,
        resourceId: doc.resource_id,
        status: doc.status,
        ipAddress: doc.ip_address,
        userAgent: doc.user_agent,
        metadata: doc.metadata ?? {},
        createdAt: doc.created_at,
      })),
      total,
    };
  }
}
