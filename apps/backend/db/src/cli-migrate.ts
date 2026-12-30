import { AgentMeshDatabase } from "./database.js";

const uri =
  process.env.MONGODB_URI?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  "mongodb://127.0.0.1:27017/agentmesh?directConnection=true";

const dbName = process.env.MONGODB_DB_NAME?.trim() || undefined;
const db = new AgentMeshDatabase(uri, dbName);
const indexes = await db.migrate();
console.log(`MongoDB ready (${uri}) — ensured ${indexes.length} indexes and default seeds.`);
await db.close();
