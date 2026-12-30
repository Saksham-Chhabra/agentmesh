import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { AnalyticsRepository, type AgentMeshDatabase } from "@agentmesh/db";
import type { UserRole } from "@agentmesh/shared";

export function registerAnalyticsRoutes(
  app: FastifyInstance,
  deps: {
    db: AgentMeshDatabase;
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireRole: (roles: readonly UserRole[]) => (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  },
): void {
  const analytics = new AnalyticsRepository(deps.db);
  const creatorGuard = [deps.requireAuth, deps.requireRole(["developer", "admin"])];
  const adminGuard = [deps.requireAuth, deps.requireRole(["admin"])];

  app.get("/api/v1/developer/analytics", { preHandler: creatorGuard }, async (request) => {
    return await analytics.getDeveloperAnalytics(request.authSession!.userId);
  });

  app.get("/api/v1/admin/overview", { preHandler: adminGuard }, async () => {
    return await analytics.getAdminOverview();
  });
}
