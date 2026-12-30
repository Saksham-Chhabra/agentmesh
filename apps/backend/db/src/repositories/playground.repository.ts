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

interface ThreadDoc {
  _id: string;
  user_id: string;
  title: string;
  mode: "browser" | "hosted";
  network_slug: string;
  manifest_url: string;
  model_id: string;
  created_at: string;
  updated_at: string;
}

interface MessageDoc {
  _id: string;
  thread_id: string;
  role: "user" | "assistant";
  content: string;
  model_id: string | null;
  charged_microcredits: number | null;
  covered_by_subscription: boolean;
  seq: number;
  created_at: string;
}

function makeThreadTitle(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, " ");
  if (!clean) return "Untitled chat";
  return clean.length > 64 ? `${clean.slice(0, 64)}…` : clean;
}

export class PlaygroundRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async listThreadsByUser(userId: string, limit = 100): Promise<PlaygroundThreadSummary[]> {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const threadsCol = await this.db.col<ThreadDoc>("playground_threads");
    const msgsCol = await this.db.col<MessageDoc>("playground_messages");

    const docs = await threadsCol
      .find({ user_id: userId }, { session: this.db.session() })
      .sort({ updated_at: -1 })
      .limit(safeLimit)
      .toArray();

    const results: PlaygroundThreadSummary[] = [];
    for (const d of docs) {
      const count = await msgsCol.countDocuments({ thread_id: d._id }, { session: this.db.session() });
      results.push({
        id: d._id,
        title: d.title,
        mode: d.mode,
        networkSlug: d.network_slug,
        manifestUrl: d.manifest_url,
        modelId: d.model_id,
        messageCount: count,
        createdAt: d.created_at,
        updatedAt: d.updated_at,
      });
    }
    return results;
  }

  public async getThreadWithMessages(userId: string, threadId: string): Promise<PlaygroundThreadDetail | null> {
    const threadsCol = await this.db.col<ThreadDoc>("playground_threads");
    const msgsCol = await this.db.col<MessageDoc>("playground_messages");

    const doc = await threadsCol.findOne({ _id: threadId, user_id: userId }, { session: this.db.session() });
    if (!doc) return null;

    const msgs = await msgsCol
      .find({ thread_id: threadId }, { session: this.db.session() })
      .sort({ seq: 1 })
      .toArray();

    return {
      id: doc._id,
      title: doc.title,
      mode: doc.mode,
      networkSlug: doc.network_slug,
      manifestUrl: doc.manifest_url,
      modelId: doc.model_id,
      messageCount: msgs.length,
      createdAt: doc.created_at,
      updatedAt: doc.updated_at,
      messages: msgs.map((m) => ({
        id: m._id,
        role: m.role,
        content: m.content,
        modelId: m.model_id,
        chargedMicrocredits: m.charged_microcredits === null ? null : Number(m.charged_microcredits),
        coveredBySubscription: Boolean(m.covered_by_subscription),
        createdAt: m.created_at,
      })),
    };
  }

  public async appendTurn(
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
  ): Promise<PlaygroundThreadDetail> {
    const now = new Date().toISOString();
    const threadId = input.threadId?.trim() || crypto.randomUUID();
    const userMsgId = crypto.randomUUID();
    const assistantMsgId = crypto.randomUUID();
    const modelId = (input.modelId ?? "").trim();
    const manifestUrl = (input.manifestUrl ?? "").trim();
    const networkSlug = input.networkSlug.trim();

    await this.db.transaction(async () => {
      const threadsCol = await this.db.col<ThreadDoc>("playground_threads");
      const msgsCol = await this.db.col<MessageDoc>("playground_messages");

      const existing = await threadsCol.findOne({ _id: threadId }, { session: this.db.session() });
      if (existing && existing.user_id !== userId) {
        throw new Error("THREAD_FORBIDDEN");
      }

      if (!existing) {
        await threadsCol.insertOne(
          {
            _id: threadId,
            user_id: userId,
            title: makeThreadTitle(input.userPrompt),
            mode: input.mode,
            network_slug: networkSlug,
            manifest_url: manifestUrl,
            model_id: modelId,
            created_at: now,
            updated_at: now,
          },
          { session: this.db.session() },
        );
      } else {
        await threadsCol.updateOne(
          { _id: threadId, user_id: userId },
          {
            $set: {
              mode: input.mode,
              network_slug: networkSlug,
              manifest_url: manifestUrl,
              model_id: modelId,
              updated_at: now,
            },
          },
          { session: this.db.session() },
        );
      }

      const lastMsg = await msgsCol
        .find({ thread_id: threadId }, { session: this.db.session() })
        .sort({ seq: -1 })
        .limit(1)
        .toArray();
      const baseSeq = lastMsg[0] ? lastMsg[0].seq + 1 : 0;

      await msgsCol.insertMany(
        [
          {
            _id: userMsgId,
            thread_id: threadId,
            role: "user",
            content: input.userPrompt,
            model_id: null,
            charged_microcredits: null,
            covered_by_subscription: false,
            seq: baseSeq,
            created_at: now,
          },
          {
            _id: assistantMsgId,
            thread_id: threadId,
            role: "assistant",
            content: input.assistantOutput,
            model_id: modelId || null,
            charged_microcredits: input.chargedMicrocredits ?? null,
            covered_by_subscription: Boolean(input.coveredBySubscription),
            seq: baseSeq + 1,
            created_at: now,
          },
        ],
        { session: this.db.session() },
      );
    });

    return (await this.getThreadWithMessages(userId, threadId))!;
  }

  public async deleteThread(userId: string, threadId: string): Promise<boolean> {
    const threadsCol = await this.db.col<ThreadDoc>("playground_threads");
    const msgsCol = await this.db.col<MessageDoc>("playground_messages");
    const res = await threadsCol.deleteOne({ _id: threadId, user_id: userId }, { session: this.db.session() });
    if (res.deletedCount === 0) return false;
    await msgsCol.deleteMany({ thread_id: threadId }, { session: this.db.session() });
    return true;
  }

  public async clearAllByUser(userId: string): Promise<number> {
    const threadsCol = await this.db.col<ThreadDoc>("playground_threads");
    const msgsCol = await this.db.col<MessageDoc>("playground_messages");
    const threads = await threadsCol.find({ user_id: userId }, { session: this.db.session() }).toArray();
    const ids = threads.map((t) => t._id);
    if (ids.length === 0) return 0;
    await msgsCol.deleteMany({ thread_id: { $in: ids } }, { session: this.db.session() });
    const res = await threadsCol.deleteMany({ user_id: userId }, { session: this.db.session() });
    return res.deletedCount;
  }
}
