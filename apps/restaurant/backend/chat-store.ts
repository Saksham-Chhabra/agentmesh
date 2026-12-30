import crypto from "node:crypto";
import { MongoClient, type Collection } from "mongodb";

export interface StoredChatMessage {
  _id: string;
  app: string;
  userId: string;
  role: "user" | "assistant";
  content: string;
  mode?: "agentmesh" | "local_bridge" | "unavailable";
  hint?: string;
  canUseLocalBridge?: boolean;
  originalQuery?: string;
  latencyMs?: number;
  partnerRestaurants?: unknown[];
  recommendedHotels?: unknown[];
  recommendedVenues?: unknown[];
  trace?: unknown[];
  createdAt: string;
}

const memoryFallback = new Map<string, StoredChatMessage[]>();

export function createChatStore(appName: string) {
  const uri =
    process.env.MONGODB_URI?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    "mongodb://127.0.0.1:27017/agentmesh?directConnection=true";

  let clientPromise: Promise<Collection<StoredChatMessage> | null> | null = null;

  async function getCollection(): Promise<Collection<StoredChatMessage> | null> {
    if (!clientPromise) {
      clientPromise = (async () => {
        try {
          const client = new MongoClient(uri, { serverSelectionTimeoutMS: 2500 });
          await client.connect();
          const col = client.db().collection<StoredChatMessage>("demo_concierge_messages");
          await col.createIndex({ app: 1, userId: 1, createdAt: 1 });
          return col;
        } catch {
          return null;
        }
      })();
    }
    return clientPromise;
  }

  function memKey(userId: string) {
    return `${appName}:${userId}`;
  }

  return {
    async list(userId: string, limit = 80): Promise<{ storage: "mongodb" | "memory"; messages: StoredChatMessage[] }> {
      const col = await getCollection();
      if (col) {
        const docs = await col
          .find({ app: appName, userId })
          .sort({ createdAt: 1 })
          .limit(limit)
          .toArray();
        return { storage: "mongodb", messages: docs };
      }
      return { storage: "memory", messages: (memoryFallback.get(memKey(userId)) ?? []).slice(-limit) };
    },

    async append(msg: Omit<StoredChatMessage, "_id" | "app" | "createdAt">): Promise<StoredChatMessage> {
      const doc: StoredChatMessage = {
        ...msg,
        _id: crypto.randomUUID(),
        app: appName,
        createdAt: new Date().toISOString(),
      };
      const col = await getCollection();
      if (col) {
        await col.insertOne(doc);
      } else {
        const k = memKey(msg.userId);
        memoryFallback.set(k, [...(memoryFallback.get(k) ?? []), doc]);
      }
      return doc;
    },

    async clear(userId: string): Promise<void> {
      const col = await getCollection();
      if (col) {
        await col.deleteMany({ app: appName, userId });
      } else {
        memoryFallback.delete(memKey(userId));
      }
    },
  };
}
