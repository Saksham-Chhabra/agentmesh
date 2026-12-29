import crypto from "node:crypto";
import type { AgentMeshDatabase } from "../database.js";

export interface PlaygroundMessageRecord {
  id: string;
  role: "user" | "assistant";
  content: string;
  modelId: string | null;
  chargedMicrocredits: number | null;
  coveredBySubscription: boolean;
  createdAt: string;
}

export interface PlaygroundThreadSummary {
  id: string;
  title: string;
  mode: "browser" | "hosted";
  networkSlug: string;
  manifestUrl: string;
  modelId: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlaygroundThreadDetail extends PlaygroundThreadSummary {
  messages: PlaygroundMessageRecord[];
}

function makeThreadTitle(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, " ");
  if (!clean) return "Untitled chat";
  return clean.length > 64 ? `${clean.slice(0, 64)}…` : clean;
}

export class PlaygroundRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public listThreadsByUser(userId: string, limit = 100): PlaygroundThreadSummary[] {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const rows = this.db.raw
      .prepare(
        `SELECT t.id, t.title, t.mode, t.network_slug, t.manifest_url, t.model_id,
                t.created_at, t.updated_at,
                (SELECT COUNT(*) FROM playground_messages m WHERE m.thread_id = t.id) AS message_count
         FROM playground_threads t
         WHERE t.user_id = ?
         ORDER BY t.updated_at DESC
         LIMIT ?`,
      )
      .all<{
        id: string;
        title: string;
        mode: "browser" | "hosted";
        network_slug: string;
        manifest_url: string;
        model_id: string;
        created_at: string;
        updated_at: string;
        message_count: number;
      }>(userId, safeLimit);

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      mode: r.mode,
      networkSlug: r.network_slug,
      manifestUrl: r.manifest_url,
      modelId: r.model_id,
      messageCount: Number(r.message_count),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  public getThreadWithMessages(userId: string, threadId: string): PlaygroundThreadDetail | null {
    const row = this.db.raw
      .prepare(
        `SELECT id, title, mode, network_slug, manifest_url, model_id, created_at, updated_at
         FROM playground_threads
         WHERE id = ? AND user_id = ?`,
      )
      .get<{
        id: string;
        title: string;
        mode: "browser" | "hosted";
        network_slug: string;
        manifest_url: string;
        model_id: string;
        created_at: string;
        updated_at: string;
      }>(threadId, userId);

    if (!row) return null;

    const msgRows = this.db.raw
      .prepare(
        `SELECT id, role, content, model_id, charged_microcredits, covered_by_subscription, created_at
         FROM playground_messages
         WHERE thread_id = ?
         ORDER BY seq ASC`,
      )
      .all<{
        id: string;
        role: "user" | "assistant";
        content: string;
        model_id: string | null;
        charged_microcredits: number | null;
        covered_by_subscription: number;
        created_at: string;
      }>(threadId);

    return {
      id: row.id,
      title: row.title,
      mode: row.mode,
      networkSlug: row.network_slug,
      manifestUrl: row.manifest_url,
      modelId: row.model_id,
      messageCount: msgRows.length,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      messages: msgRows.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        modelId: m.model_id,
        chargedMicrocredits: m.charged_microcredits === null ? null : Number(m.charged_microcredits),
        coveredBySubscription: m.covered_by_subscription === 1,
        createdAt: m.created_at,
      })),
    };
  }

  public appendTurn(
    userId: string,
    input: {
      threadId?: string;
      mode: "browser" | "hosted";
      networkSlug: string;
      manifestUrl?: string;
      modelId?: string;
      userPrompt: string;
      assistantOutput: string;
      chargedMicrocredits?: number | null;
      coveredBySubscription?: boolean;
    },
  ): PlaygroundThreadDetail {
    const now = new Date().toISOString();
    const threadId = input.threadId?.trim() || crypto.randomUUID();
    const userMsgId = crypto.randomUUID();
    const assistantMsgId = crypto.randomUUID();
    const modelId = (input.modelId ?? "").trim();
    const manifestUrl = (input.manifestUrl ?? "").trim();
    const networkSlug = input.networkSlug.trim();

    this.db.transaction(() => {
      const existing = this.db.raw
        .prepare("SELECT id, user_id FROM playground_threads WHERE id = ?")
        .get<{ id: string; user_id: string }>(threadId);

      if (existing && existing.user_id !== userId) {
        throw new Error("THREAD_FORBIDDEN");
      }

      if (!existing) {
        this.db.raw
          .prepare(
            `INSERT INTO playground_threads
             (id, user_id, title, mode, network_slug, manifest_url, model_id, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            threadId,
            userId,
            makeThreadTitle(input.userPrompt),
            input.mode,
            networkSlug,
            manifestUrl,
            modelId,
            now,
            now,
          );
      } else {
        this.db.raw
          .prepare(
            `UPDATE playground_threads
             SET mode = ?, network_slug = ?, manifest_url = ?, model_id = ?, updated_at = ?
             WHERE id = ? AND user_id = ?`,
          )
          .run(input.mode, networkSlug, manifestUrl, modelId, now, threadId, userId);
      }

      const maxRow = this.db.raw
        .prepare("SELECT COALESCE(MAX(seq), -1) AS max_seq FROM playground_messages WHERE thread_id = ?")
        .get<{ max_seq: number }>(threadId);
      const baseSeq = Number(maxRow?.max_seq ?? -1) + 1;

      const insertMsg = this.db.raw.prepare(
        `INSERT INTO playground_messages
         (id, thread_id, role, content, model_id, charged_microcredits, covered_by_subscription, seq, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      insertMsg.run(userMsgId, threadId, "user", input.userPrompt, null, null, 0, baseSeq, now);
      insertMsg.run(
        assistantMsgId,
        threadId,
        "assistant",
        input.assistantOutput,
        modelId || null,
        input.chargedMicrocredits ?? null,
        input.coveredBySubscription ? 1 : 0,
        baseSeq + 1,
        now,
      );
    });

    return this.getThreadWithMessages(userId, threadId)!;
  }

  public deleteThread(userId: string, threadId: string): boolean {
    const res = this.db.raw
      .prepare("DELETE FROM playground_threads WHERE id = ? AND user_id = ?")
      .run(threadId, userId);
    return Number(res.changes) > 0;
  }

  public clearAllByUser(userId: string): number {
    const res = this.db.raw
      .prepare("DELETE FROM playground_threads WHERE user_id = ?")
      .run(userId);
    return Number(res.changes);
  }
}
