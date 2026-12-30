import { z } from "zod";

/**
 * Worldwide Agentic Web (WWAW) MVP 0.3 & Neuro SAN compatible schemas.
 * Pure declarative representations — never store API keys or secrets here.
 */
export const WWAW_SPEC_PROFILE = "worldwide-agentic-web-mvp-0.3" as const;

const FORBIDDEN_SECRET_KEYS = new Set([
  "api_key",
  "apikey",
  "secret",
  "secret_key",
  "access_token",
  "private_key",
  "authorization",
  "password",
  "bearer",
  "client_secret",
]);

function assertNoSecretKeys(value: unknown, path = "$"): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoSecretKeys(item, `${path}[${index}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      const normalized = key.toLowerCase().replace(/[^a-z0-9_]/g, "");
      if (FORBIDDEN_SECRET_KEYS.has(normalized)) {
        throw new Error(`Forbidden credential field "${key}" detected at ${path}.${key}.`);
      }
      assertNoSecretKeys(nested, `${path}.${key}`);
    }
  }
}

export const JsonSchemaObjectSchema = z
  .object({
    type: z.enum(["object", "string", "number", "integer", "boolean", "array"]).optional(),
    description: z.string().optional(),
    properties: z.record(z.unknown()).optional(),
    required: z.array(z.string()).optional(),
    items: z.record(z.unknown()).optional(),
    additionalProperties: z.union([z.boolean(), z.record(z.unknown())]).optional(),
  })
  .passthrough();

export const AgentFunctionSchema = z.object({
  description: z.string().min(1).max(2000),
  parameters: JsonSchemaObjectSchema.optional(),
});

export const ModelPreferenceTierSchema = z.enum(["primary", "premium", "byok", "caller_default"]);
export type ModelPreferenceTier = z.infer<typeof ModelPreferenceTierSchema>;

export const NeuroSanAgentSpecSchema = z
  .object({
    name: z
      .string()
      .min(1)
      .max(120)
      .regex(/^[a-zA-Z0-9_-]+$/, "Agent name must be alphanumeric with _ or -."),
    function: AgentFunctionSchema.optional(),
    instructions: z.string().max(32000).optional(),
    command: z.string().max(4000).optional(),
    tools: z.array(z.string().min(1).max(200)).default([]),
    allow: z.record(z.unknown()).optional(),
    class: z.string().max(255).optional(),
    toolbox: z.string().max(200).optional(),
    output_schema: JsonSchemaObjectSchema.optional(),
    model_preference: ModelPreferenceTierSchema.optional(),
  })
  .passthrough();
export type NeuroSanAgentSpec = z.infer<typeof NeuroSanAgentSpecSchema>;

export const ResolvedNetworkSchema = z
  .object({
    metadata: z
      .object({
        description: z.string().max(2000).optional(),
        tags: z.array(z.string().max(64)).max(32).optional(),
        version: z.string().max(64).optional(),
        author: z.string().max(120).optional(),
        license: z.string().max(64).optional(),
      })
      .passthrough()
      .optional(),
    commondefs: z
      .object({
        replacement_strings: z.record(z.string()).optional(),
        replacement_values: z.record(z.unknown()).optional(),
      })
      .optional(),
    /** Model configuration is strictly abstract / hint-only; never embeds credentials. */
    llm_config: z
      .object({
        tier: ModelPreferenceTierSchema.default("caller_default"),
        temperature: z.number().min(0).max(2).optional(),
        max_tokens: z.number().int().positive().max(128000).optional(),
      })
      .strict()
      .optional(),
    max_steps: z.number().int().min(1).max(200).default(25),
    max_iterations: z.number().int().min(1).max(100).default(20),
    max_execution_seconds: z.number().int().min(5).max(600).default(120),
    max_attempts: z.number().int().min(1).max(5).default(2),
    sly_data_schema: JsonSchemaObjectSchema.optional(),
    /** Neuro SAN convention: the first element of `tools` is the `front_man`. */
    tools: z.array(NeuroSanAgentSpecSchema).min(1, "A network must define at least one agent (front_man)."),
  })
  .superRefine((data, ctx) => {
    try {
      assertNoSecretKeys(data);
    } catch (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: err instanceof Error ? err.message : "Secret keys are forbidden in portable network JSON.",
      });
    }

    const seen = new Set<string>();
    for (const agent of data.tools) {
      if (seen.has(agent.name)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate agent name "${agent.name}" in network tools array.`,
        });
      }
      seen.add(agent.name);
    }
  });
export type ResolvedNetwork = z.infer<typeof ResolvedNetworkSchema>;

export const HttpUrlSchema = z
  .string()
  .url()
  .refine((val) => val.startsWith("https://") || val.startsWith("http://"), {
    message: "URL must use http:// or https:// scheme.",
  });

export const McpServerLinkSchema = z
  .object({
    url: HttpUrlSchema,
    description: z.string().max(500).nullable().optional(),
    allowed_tools: z.array(z.string().min(1).max(120)).max(64).optional(),
    allow_writes: z.boolean().default(false),
  })
  .strict();
export type McpServerLink = z.infer<typeof McpServerLinkSchema>;

export const LinksManifestSchema = z
  .object({
    spec_profile: z.literal(WWAW_SPEC_PROFILE).default(WWAW_SPEC_PROFILE),
    network: z.string().min(1).max(120),
    peers: z
      .record(
        z
          .string()
          .min(1)
          .max(120)
          .regex(/^[a-zA-Z0-9_-]+$/),
        z.object({
          manifest_url: HttpUrlSchema,
          network_name: z.string().min(1).max(120),
          description: z.string().max(500).nullable().optional(),
          requires_consent: z.boolean().default(true),
        }),
      )
      .default({}),
    mcp_servers: z
      .record(
        z
          .string()
          .min(1)
          .max(120)
          .regex(/^[a-zA-Z0-9_-]+$/),
        McpServerLinkSchema,
      )
      .optional(),
  })
  .strict();
export type LinksManifest = z.infer<typeof LinksManifestSchema>;

export const ManifestNetworkEntrySchema = z
  .object({
    name: z.string().min(1).max(120),
    slug: z.string().min(1).max(120),
    version: z.string().min(1).max(64),
    front_agent: z.string().min(1).max(120),
    description: z.string().max(2000).default(""),
    network_url: HttpUrlSchema,
    links_url: HttpUrlSchema.optional(),
    capabilities: z.array(z.string().max(120)).default([]),
    execution_modes: z.array(z.enum(["browser_local", "hosted_authenticated"])).min(1),
    tags: z.array(z.string().max(64)).default([]),
    checksum_sha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  })
  .strict();
export type ManifestNetworkEntry = z.infer<typeof ManifestNetworkEntrySchema>;

export const AgentManifestSchema = z
  .object({
    spec_profile: z.literal(WWAW_SPEC_PROFILE),
    site: z
      .object({
        name: z.string().min(1).max(120),
        origin: HttpUrlSchema,
        description: z.string().max(1000).optional(),
      })
      .strict(),
    generated_at: z.string().datetime(),
    policies: z
      .object({
        caller_controls_router: z.literal(true),
        cross_origin_requires_consent: z.literal(true),
        private_context_stripped: z.literal(true),
      })
      .strict(),
    allowed_peers: z.array(HttpUrlSchema).default([]),
    networks: z.array(ManifestNetworkEntrySchema),
  })
  .strict();
export type AgentManifest = z.infer<typeof AgentManifestSchema>;

export function validateNoSecrets(input: unknown): void {
  assertNoSecretKeys(input);
}

/** Ensures a network object has a valid front_man (first entry in tools). */
export function getFrontAgent(network: ResolvedNetwork): NeuroSanAgentSpec {
  const front = network.tools[0];
  if (!front) {
    throw new Error("Network has no front agent.");
  }
  return front;
}
