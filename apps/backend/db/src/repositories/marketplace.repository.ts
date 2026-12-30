import crypto from "node:crypto";
import { escapeRegex, type AgentMeshDatabase } from "../database.js";
import type { NetworkDoc } from "./network.repository.js";

export interface MarketplaceListingItem {
  networkId: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  visibility: "public" | "discoverable";
  frontAgent: string | null;
  pricingMode: "free_local" | "per_execution" | "subscription";
  priceMicrocredits: number;
  latestPublishedVersion: string;
  executionBadge: "browser_public" | "hosted_paid" | "private_auth" | "hybrid";
  hasExternalTools: boolean;
  capabilities: string[];
  modelRequirements: string[];
  creatorName: string;
  creatorHandle: string | null;
  creatorVerified: boolean;
  avgRating: number | null;
  reviewCount: number;
  executionCount: number;
  updatedAt: string;
}

export interface ReviewRecord {
  id: string;
  networkId: string;
  userId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceListingDoc {
  _id: string; // network_id
  headline: string;
  documentation_md: string;
  examples: unknown[];
  capabilities: string[];
  model_requirements: string[];
  has_external_tools: boolean;
  execution_badge: "browser_public" | "hosted_paid" | "private_auth" | "hybrid";
  featured: boolean;
  updated_at: string;
}

interface ReviewDoc {
  _id: string;
  network_id: string;
  user_id: string;
  rating: number;
  comment: string;
  created_at: string;
  updated_at: string;
}

interface UserNameDoc {
  _id: string;
  display_name: string;
}

interface ProfileHandleDoc {
  _id: string;
  handle: string;
  is_verified: boolean;
}

export class MarketplaceRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  private async hydrateListing(net: NetworkDoc, ml: MarketplaceListingDoc): Promise<MarketplaceListingItem> {
    const [usersCol, profilesCol, reviewsCol, execsCol] = await Promise.all([
      this.db.col<UserNameDoc>("users"),
      this.db.col<ProfileHandleDoc>("creator_profiles"),
      this.db.col<ReviewDoc>("reviews"),
      this.db.col("execution_logs"),
    ]);

    const [creator, profile, reviews, executionCount] = await Promise.all([
      usersCol.findOne({ _id: net.owner_user_id }, { session: this.db.session() }),
      profilesCol.findOne({ _id: net.owner_user_id }, { session: this.db.session() }),
      reviewsCol.find({ network_id: net._id }, { session: this.db.session() }).toArray(),
      execsCol.countDocuments({ network_id: net._id }, { session: this.db.session() }),
    ]);

    const avgRating =
      reviews.length > 0
        ? Number((reviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviews.length).toFixed(2))
        : null;

    return {
      networkId: net._id,
      slug: net.slug,
      title: net.title,
      description: net.description ?? "",
      category: net.category,
      visibility: net.visibility as "public" | "discoverable",
      frontAgent: net.front_agent,
      pricingMode: net.pricing_mode,
      priceMicrocredits: Number(net.price_microcredits ?? 0),
      latestPublishedVersion: net.latest_published_version!,
      executionBadge: ml.execution_badge,
      hasExternalTools: Boolean(ml.has_external_tools),
      capabilities: ml.capabilities ?? [],
      modelRequirements: ml.model_requirements ?? [],
      creatorName: creator?.display_name ?? "Creator",
      creatorHandle: profile?.handle ?? null,
      creatorVerified: Boolean(profile?.is_verified),
      avgRating,
      reviewCount: reviews.length,
      executionCount,
      updatedAt: net.updated_at,
    };
  }

  public async search(filters: {
    q?: string;
    category?: string;
    executionBadge?: string;
    pricingMode?: string;
    limit: number;
    offset: number;
  }): Promise<{ items: MarketplaceListingItem[]; total: number }> {
    const [netsCol, listingsCol] = await Promise.all([
      this.db.col<NetworkDoc>("networks"),
      this.db.col<MarketplaceListingDoc>("marketplace_listings"),
    ]);

    const netFilter: Record<string, unknown> = {
      status: "published",
      visibility: { $in: ["public", "discoverable"] },
      latest_published_version: { $ne: null },
    };

    if (filters.q?.trim()) {
      const rx = new RegExp(escapeRegex(filters.q.trim()), "i");
      netFilter.$or = [{ title: rx }, { description: rx }, { slug: rx }];
    }
    if (filters.category?.trim() && filters.category !== "all") {
      netFilter.category = filters.category.trim().toLowerCase();
    }
    if (filters.pricingMode?.trim() && filters.pricingMode !== "all") {
      netFilter.pricing_mode = filters.pricingMode.trim();
    }

    if (filters.executionBadge?.trim() && filters.executionBadge !== "all") {
      const badge = filters.executionBadge.trim();
      const badgeFilter =
        badge === "browser_public"
          ? { execution_badge: { $in: ["browser_public", "hybrid"] as Array<MarketplaceListingDoc["execution_badge"]> } }
          : badge === "hosted_paid"
            ? { execution_badge: { $in: ["hosted_paid", "hybrid"] as Array<MarketplaceListingDoc["execution_badge"]> } }
            : { execution_badge: badge as MarketplaceListingDoc["execution_badge"] };
      const matchingListings = await listingsCol
        .find(badgeFilter, { session: this.db.session() })
        .toArray();
      netFilter._id = { $in: matchingListings.map((m) => m._id) };
    }

    const allNets = await netsCol
      .find(netFilter, { session: this.db.session() })
      .sort({ updated_at: -1 })
      .toArray();

    const listingDocs = await listingsCol
      .find({ _id: { $in: allNets.map((n) => n._id) } }, { session: this.db.session() })
      .toArray();
    const listingMap = new Map(listingDocs.map((m) => [m._id, m]));

    const joined = allNets
      .map((n) => ({ net: n, ml: listingMap.get(n._id) }))
      .filter((x): x is { net: NetworkDoc; ml: MarketplaceListingDoc } => Boolean(x.ml));

    const total = joined.length;
    const page = joined.slice(filters.offset, filters.offset + filters.limit);
    const items = await Promise.all(page.map((p) => this.hydrateListing(p.net, p.ml)));

    return { items, total };
  }

  public async getDetailBySlug(slug: string): Promise<(MarketplaceListingItem & { documentationMd: string }) | null> {
    const [netsCol, listingsCol] = await Promise.all([
      this.db.col<NetworkDoc>("networks"),
      this.db.col<MarketplaceListingDoc>("marketplace_listings"),
    ]);

    const net = await netsCol.findOne(
      {
        slug: slug.trim().toLowerCase(),
        status: "published",
        visibility: { $in: ["public", "discoverable"] },
        latest_published_version: { $ne: null },
      },
      { session: this.db.session() },
    );
    if (!net) return null;

    const ml = await listingsCol.findOne({ _id: net._id }, { session: this.db.session() });
    if (!ml) return null;

    const item = await this.hydrateListing(net, ml);
    return { ...item, documentationMd: ml.documentation_md ?? "" };
  }

  public async listCategories(): Promise<Array<{ category: string; count: number }>> {
    const [netsCol, listingsCol] = await Promise.all([
      this.db.col<NetworkDoc>("networks"),
      this.db.col<MarketplaceListingDoc>("marketplace_listings"),
    ]);
    const listings = await listingsCol.find({}, { projection: { _id: 1 }, session: this.db.session() }).toArray();
    const ids = listings.map((l) => l._id);
    if (ids.length === 0) return [];

    const nets = await netsCol
      .find(
        {
          _id: { $in: ids },
          status: "published",
          visibility: { $in: ["public", "discoverable"] },
        },
        { session: this.db.session() },
      )
      .toArray();

    const counts = new Map<string, number>();
    for (const n of nets) {
      counts.set(n.category, (counts.get(n.category) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
  }

  public async upsertReview(input: {
    networkId: string;
    userId: string;
    rating: number;
    comment: string;
  }): Promise<ReviewRecord> {
    const now = new Date().toISOString();
    const col = await this.db.col<ReviewDoc>("reviews");
    await col.updateOne(
      { network_id: input.networkId, user_id: input.userId },
      {
        $set: {
          rating: input.rating,
          comment: input.comment,
          updated_at: now,
        },
        $setOnInsert: {
          _id: crypto.randomUUID(),
          network_id: input.networkId,
          user_id: input.userId,
          created_at: now,
        },
      },
      { upsert: true, session: this.db.session() },
    );
    const reviews = await this.listReviews(input.networkId);
    return reviews.find((r) => r.userId === input.userId)!;
  }

  public async listReviews(networkId: string): Promise<ReviewRecord[]> {
    const [reviewsCol, usersCol] = await Promise.all([
      this.db.col<ReviewDoc>("reviews"),
      this.db.col<UserNameDoc>("users"),
    ]);
    const docs = await reviewsCol
      .find({ network_id: networkId }, { session: this.db.session() })
      .sort({ updated_at: -1 })
      .toArray();

    const userDocs = await usersCol
      .find({ _id: { $in: docs.map((d) => d.user_id) } }, { session: this.db.session() })
      .toArray();
    const nameById = new Map(userDocs.map((u) => [u._id, u.display_name]));

    return docs.map((r) => ({
      id: r._id,
      networkId: r.network_id,
      userId: r.user_id,
      authorName: nameById.get(r.user_id) ?? "User",
      rating: Number(r.rating),
      comment: r.comment,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }
}
