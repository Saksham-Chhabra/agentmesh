import { buildHostedApp } from "./app.js";

async function start() {
  const { app } = await buildHostedApp();
  const host = process.env.HOSTED_RUNTIME_HOST ?? "127.0.0.1";
  const port = Number(process.env.HOSTED_RUNTIME_PORT ?? 4100);
  await app.listen({ host, port });
  app.log.info(`AgentMesh Hosted Runtime running on http://${host}:${port}`);
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
