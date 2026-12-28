import crypto from "node:crypto";
import type { AgentMeshDatabase } from "../database.js";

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

export class MarketplaceRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public search(filters: {
    q?: string;
    category?: string;
    executionBadge?: string;
    pricingMode?: string;
    limit: number;
    offset: number;
  }): { items: MarketplaceListingItem[]; total: number } {
    const clauses = [
      "n.status = 'published'",
      "n.visibility IN ('public', 'discoverable')",
      "n.latest_published_version IS NOT NULL",
    ];
    const params: unknown[] = [];

    if (filters.q?.trim()) {
      clauses.push("(n.title LIKE ? OR n.description LIKE ? OR n.slug LIKE ?)");
      const like = `%${filters.q.trim()}%`;
      params.push(like, like, like);
    }
    if (filters.category?.trim() && filters.category !== "all") {
      clauses.push("n.category = ?");
      params.push(filters.category.trim().toLowerCase());
    }
    if (filters.executionBadge?.trim() && filters.executionBadge !== "all") {
      const badge = filters.executionBadge.trim();
      if (badge === "browser_public") {
        // Hybrid networks are publicly inspectable/browser-runnable AND offer paid hosted execution
        clauses.push("ml.execution_badge IN ('browser_public', 'hybrid')");
      } else if (badge === "hosted_paid") {
        // Hybrid networks support paid/subscription hosted execution
        clauses.push("ml.execution_badge IN ('hosted_paid', 'hybrid')");
      } else {
        clauses.push("ml.execution_badge = ?");
        params.push(badge);
      }
    }
    if (filters.pricingMode?.trim() && filters.pricingMode !== "all") {
      clauses.push("n.pricing_mode = ?");
      params.push(filters.pricingMode.trim());
    }

    const whereSql = clauses.join(" AND ");
    const rows = this.db.raw
      .prepare(
        `SELECT n.id AS network_id, n.slug, n.title, n.description, n.category, n.visibility,
                n.front_agent, n.pricing_mode, n.price_microcredits, n.latest_published_version,
                n.updated_at,
                ml.execution_badge, ml.has_external_tools, ml.capabilities_json, ml.model_requirements_json,
                u.display_name AS creator_name,
                cp.handle AS creator_handle, cp.is_verified AS creator_verified,
                (SELECT AVG(r.rating) FROM reviews r WHERE r.network_id = n.id) AS avg_rating,
                (SELECT COUNT(*) FROM reviews r WHERE r.network_id = n.id) AS review_count,
                (SELECT COUNT(*) FROM execution_logs e WHERE e.network_id = n.id) AS execution_count
         FROM networks n
         INNER JOIN marketplace_listings ml ON ml.network_id = n.id
         INNER JOIN users u ON u.id = n.owner_user_id
         LEFT JOIN creator_profiles cp ON cp.user_id = n.owner_user_id
         WHERE ${whereSql}
         ORDER BY n.updated_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all<Record<string, unknown>>(...params, filters.limit, filters.offset);

    const totalRow = this.db.raw
      .prepare(
        `SELECT COUNT(*) AS count
         FROM networks n
         INNER JOIN marketplace_listings ml ON ml.network_id = n.id
         WHERE ${whereSql}`,
      )
      .get<{ count: number }>(...params);

    return {
      items: rows.map(mapListingRow),
      total: Number(totalRow?.count ?? 0),
    };
  }

  public getDetailBySlug(slug: string): (MarketplaceListingItem & { documentationMd: string }) | null {
    const row = this.db.raw
      .prepare(
        `SELECT n.id AS network_id, n.slug, n.title, n.description, n.category, n.visibility,
                n.front_agent, n.pricing_mode, n.price_microcredits, n.latest_published_version,
                n.updated_at,
                ml.execution_badge, ml.has_external_tools, ml.capabilities_json,
                ml.model_requirements_json, ml.documentation_md,
                u.display_name AS creator_name,
                cp.handle AS creator_handle, cp.is_verified AS creator_verified,
                (SELECT AVG(r.rating) FROM reviews r WHERE r.network_id = n.id) AS avg_rating,
                (SELECT COUNT(*) FROM reviews r WHERE r.network_id = n.id) AS review_count,
                (SELECT COUNT(*) FROM execution_logs e WHERE e.network_id = n.id) AS execution_count
         FROM networks n
         INNER JOIN marketplace_listings ml ON ml.network_id = n.id
         INNER JOIN users u ON u.id = n.owner_user_id
         LEFT JOIN creator_profiles cp ON cp.user_id = n.owner_user_id
         WHERE n.slug = ? AND n.status = 'published' AND n.visibility IN ('public', 'discoverable')`,
      )
      .get<Record<string, unknown>>(slug.trim().toLowerCase());
    if (!row) return null;
    return {
      ...mapListingRow(row),
      documentationMd: String(row.documentation_md ?? ""),
    };
  }

  public listCategories(): Array<{ category: string; count: number }> {
    const rows = this.db.raw
      .prepare(
        `SELECT n.category, COUNT(*) AS count
         FROM networks n
         INNER JOIN marketplace_listings ml ON ml.network_id = n.id
         WHERE n.status = 'published' AND n.visibility IN ('public', 'discoverable')
         GROUP BY n.category
         ORDER BY count DESC, n.category ASC`,
      )
      .all<{ category: string; count: number }>();
    return rows.map((r) => ({ category: r.category, count: Number(r.count) }));
  }

  public upsertReview(input: {
    networkId: string;
    userId: string;
    rating: number;
    comment: string;
  }): ReviewRecord {
    const now = new Date().toISOString();
    const existing = this.db.raw
      .prepare("SELECT id FROM reviews WHERE network_id = ? AND user_id = ?")
      .get<{ id: string }>(input.networkId, input.userId);
    const id = existing?.id ?? crypto.randomUUID();
    if (existing) {
      this.db.raw
        .prepare("UPDATE reviews SET rating = ?, comment = ?, updated_at = ? WHERE id = ?")
        .run(input.rating, input.comment, now, id);
    } else {
      this.db.raw
        .prepare(
          `INSERT INTO reviews (id, network_id, user_id, rating, comment, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(id, input.networkId, input.userId, input.rating, input.comment, now, now);
    }
    return this.listReviews(input.networkId).find((r) => r.id === id)!;
  }

  public listReviews(networkId: string): ReviewRecord[] {
    const rows = this.db.raw
      .prepare(
        `SELECT r.*, u.display_name AS author_name
         FROM reviews r
         INNER JOIN users u ON u.id = r.user_id
         WHERE r.network_id = ?
         ORDER BY r.updated_at DESC`,
      )
      .all<{
        id: string;
        network_id: string;
        user_id: string;
        author_name: string;
        rating: number;
        comment: string;
        created_at: string;
        updated_at: string;
      }>(networkId);
    return rows.map((r) => ({
      id: r.id,
      networkId: r.network_id,
      userId: r.user_id,
      authorName: r.author_name,
      rating: Number(r.rating),
      comment: r.comment,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }
}

function mapListingRow(r: Record<string, unknown>): MarketplaceListingItem {
  return {
    networkId: String(r.network_id),
    slug: String(r.slug),
    title: String(r.title),
    description: String(r.description ?? ""),
    category: String(r.category),
    visibility: r.visibility as "public" | "discoverable",
    frontAgent: r.front_agent ? String(r.front_agent) : null,
    pricingMode: r.pricing_mode as MarketplaceListingItem["pricingMode"],
    priceMicrocredits: Number(r.price_microcredits ?? 0),
    latestPublishedVersion: String(r.latest_published_version),
    executionBadge: r.execution_badge as MarketplaceListingItem["executionBadge"],
    hasExternalTools: Number(r.has_external_tools) === 1,
    capabilities: JSON.parse(String(r.capabilities_json ?? "[]")) as string[],
    modelRequirements: JSON.parse(String(r.model_requirements_json ?? "[]")) as string[],
    creatorName: String(r.creator_name),
    creatorHandle: r.creator_handle ? String(r.creator_handle) : null,
    creatorVerified: Number(r.creator_verified ?? 0) === 1,
    avgRating: r.avg_rating !== null && r.avg_rating !== undefined ? Number(Number(r.avg_rating).toFixed(2)) : null,
    reviewCount: Number(r.review_count ?? 0),
    executionCount: Number(r.execution_count ?? 0),
    updatedAt: String(r.updated_at),
  };
}
