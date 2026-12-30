import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  BillingRepository,
  CreatorProfileRepository,
  MarketplaceRepository,
  NetworkRepository,
  PublishRepository,
  type AgentMeshDatabase,
} from "@agentmesh/db";
import type { ResolvedNetwork } from "@agentmesh/shared";
import { PaginationQuerySchema } from "@agentmesh/shared";
import { z } from "zod";
import type { AppConfig } from "../config.js";

const ReviewInputSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(2000).default(""),
  })
  .strict();

export function registerMarketplaceRoutes(
  app: FastifyInstance,
  deps: {
    db: AgentMeshDatabase;
    config: AppConfig;
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  },
): void {
  const { db, config, requireAuth } = deps;
  const marketplace = new MarketplaceRepository(db);
  const networks = new NetworkRepository(db);
  const publishes = new PublishRepository(db);
  const billing = new BillingRepository(db);
  const creators = new CreatorProfileRepository(db);
  const baseOrigin = config.publicSiteUrl.replace(/\/+$/, "");

  app.get("/api/v1/marketplace", async (request) => {
    const q = request.query as {
      q?: string;
      category?: string;
      executionBadge?: string;
      pricingMode?: string;
    };
    const { limit, offset } = PaginationQuerySchema.parse(request.query);
    const result = await marketplace.search({
      q: typeof q.q === "string" ? q.q : undefined,
      category: typeof q.category === "string" ? q.category : undefined,
      executionBadge: typeof q.executionBadge === "string" ? q.executionBadge : undefined,
      pricingMode: typeof q.pricingMode === "string" ? q.pricingMode : undefined,
      limit,
      offset,
    });
    return {
      ...result,
      categories: await marketplace.listCategories(),
    };
  });

  app.get("/api/v1/marketplace/categories", async () => {
    return { categories: await marketplace.listCategories() };
  });

  app.get<{ Params: { slug: string } }>("/api/v1/marketplace/:slug", async (request, reply) => {
    const detail = await marketplace.getDetailBySlug(request.params.slug);
    if (!detail) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Marketplace listing not found." });
    }
    const plans = await billing.listPricingPlans(detail.networkId);
    const reviews = await marketplace.listReviews(detail.networkId);
    // Expose only the public front-agent input JSON schema (never private instructions/prompts).
    let inputSchema: Record<string, unknown> | null = null;
    if (detail.latestPublishedVersion) {
      const ver = await publishes.findVersion(detail.networkId, detail.latestPublishedVersion);
      if (ver?.resolvedNetworkJson) {
        try {
          const resolved = JSON.parse(ver.resolvedNetworkJson) as ResolvedNetwork;
          const params = resolved.tools[0]?.function?.parameters;
          if (params && typeof params === "object") {
            inputSchema = params as Record<string, unknown>;
          }
        } catch {
          inputSchema = null;
        }
      }
    }
    return {
      listing: detail,
      pricingPlans: plans,
      reviews,
      inputSchema,
      urls: {
        manifest: `${baseOrigin}/networks/${detail.slug}/agent-manifest.json`,
        networkJson:
          detail.visibility === "public" || detail.pricingMode === "free_local"
            ? `${baseOrigin}/networks/${detail.slug}/${detail.latestPublishedVersion}/network.json`
            : null,
        bundle: `${baseOrigin}/networks/${detail.slug}/${detail.latestPublishedVersion}/bundle`,
      },
    };
  });

  app.get<{ Params: { slug: string } }>("/api/v1/marketplace/:slug/reviews", async (request, reply) => {
    const detail = await marketplace.getDetailBySlug(request.params.slug);
    if (!detail) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Listing not found." });
    }
    return { reviews: await marketplace.listReviews(detail.networkId) };
  });

  app.post<{ Params: { slug: string } }>(
    "/api/v1/marketplace/:slug/reviews",
    { preHandler: requireAuth },
    async (request, reply) => {
      const detail = await marketplace.getDetailBySlug(request.params.slug);
      if (!detail) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Listing not found." });
      }
      const body = ReviewInputSchema.parse(request.body);
      const review = await marketplace.upsertReview({
        networkId: detail.networkId,
        userId: request.authSession!.userId,
        rating: body.rating,
        comment: body.comment,
      });
      return reply.code(201).send({ review });
    },
  );

  app.get<{ Params: { handle: string } }>("/api/v1/creators/:handle", async (request, reply) => {
    const profile = await creators.findByHandle(request.params.handle);
    if (!profile) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Creator profile not found." });
    }
    const published = (await networks.listByOwner(profile.userId))
      .filter((n) => n.status === "published" && n.visibility !== "private")
      .map((n) => ({
        slug: n.slug,
        title: n.title,
        description: n.description,
        category: n.category,
        visibility: n.visibility,
        pricingMode: n.pricingMode,
        priceMicrocredits: n.priceMicrocredits,
        latestPublishedVersion: n.latestPublishedVersion,
      }));
    return {
      creator: profile,
      networks: published,
    };
  });
}
