import path from "node:path";
import { fileURLToPath } from "node:url";
import { AgentMeshDatabase } from "./database.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../..");
const dbPath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.resolve(repoRoot, "data/agentmesh.sqlite");
const db = new AgentMeshDatabase(dbPath);
const applied = db.migrate();
console.log(
  applied.length > 0
    ? `Applied migrations to ${dbPath}: ${applied.join(", ")}`
    : `Database ${dbPath} is already up to date.`,
);
db.close();
