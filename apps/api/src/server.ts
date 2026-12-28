import { buildApp } from "./app.js";

async function start() {
  const { app, config } = await buildApp();
  await app.listen({ host: config.host, port: config.port });
  app.log.info(`AgentMesh Control Plane API running on http://${config.host}:${config.port}`);
}

start().catch((err) => {
  console.error("Failed to start AgentMesh API:", err);
  process.exit(1);
});
