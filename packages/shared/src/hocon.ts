import type {
  NetworkDraftDefinition,
  NetworkValidationIssue,
  NetworkValidationResult,
} from "./studio.js";
import {
  LinksManifestSchema,
  ResolvedNetworkSchema,
  WWAW_SPEC_PROFILE,
  type LinksManifest,
  type ResolvedNetwork,
} from "./wwaw.js";

const SECRET_TEXT_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "OpenAI/DeepSeek-style sk- key", regex: /\bsk-[A-Za-z0-9_-]{16,}\b/ },
  { label: "Bearer token literal", regex: /\bBearer\s+[A-Za-z0-9._-]{20,}\b/i },
  { label: "AWS access key ID", regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "Private key block", regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

// -----------------------------------------------------------------------------
// Pure-TS safe Neuro SAN HOCON parser (no eval, no arbitrary code execution)
// Supports comments (//, #), unquoted keys, : or = separators, optional commas,
// triple-quoted """...""" strings, nested objects/arrays, booleans/numbers/null,
// and ${commondefs.replacement_strings.X} / ${replacement_strings.X} lookup.
// -----------------------------------------------------------------------------

class HoconParser {
  private pos = 0;

  constructor(private readonly input: string) {}

  public parseRoot(): Record<string, unknown> {
    this.skipWsAndComments();
    if (this.peek() === "{") {
      const obj = this.parseObject();
      this.skipWsAndComments();
      if (this.pos < this.input.length) {
        throw this.error("Unexpected trailing characters after root object.");
      }
      return obj;
    }
    // Root-level bare object (standard HOCON allows omitting outer braces)
    return this.parseObjectBody(false);
  }

  private peek(offset = 0): string {
    return this.input[this.pos + offset] ?? "";
  }

  private error(message: string): Error {
    const slice = this.input.slice(0, this.pos);
    const line = slice.split("\n").length;
    const col = slice.length - slice.lastIndexOf("\n");
    return new Error(`HOCON syntax error at line ${line}, col ${col}: ${message}`);
  }

  private skipWsAndComments(): void {
    while (this.pos < this.input.length) {
      const ch = this.input[this.pos]!;
      if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
        this.pos++;
        continue;
      }
      if (ch === "#") {
        while (this.pos < this.input.length && this.input[this.pos] !== "\n") this.pos++;
        continue;
      }
      if (ch === "/" && this.input[this.pos + 1] === "/") {
        this.pos += 2;
        while (this.pos < this.input.length && this.input[this.pos] !== "\n") this.pos++;
        continue;
      }
      break;
    }
  }

  private parseObject(): Record<string, unknown> {
    this.expect("{");
    return this.parseObjectBody(true);
  }

  private parseObjectBody(expectClosingBrace: boolean): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    while (this.pos < this.input.length) {
      this.skipWsAndComments();
      if (expectClosingBrace && this.peek() === "}") {
        this.pos++;
        return result;
      }
      if (!expectClosingBrace && this.pos >= this.input.length) {
        return result;
      }

      const key = this.parseKey();
      this.skipWsAndComments();
      const sep = this.peek();
      if (sep === ":" || sep === "=") {
        this.pos++;
        this.skipWsAndComments();
        result[key] = this.parseValue();
      } else if (sep === "{") {
        result[key] = this.parseObject();
      } else {
        throw this.error(`Expected ":", "=", or "{" after key "${key}".`);
      }

      this.skipWsAndComments();
      if (this.peek() === ",") {
        this.pos++;
      }
    }

    if (expectClosingBrace) {
      throw this.error('Unterminated object — expected "}".');
    }
    return result;
  }

  private parseArray(): unknown[] {
    this.expect("[");
    const items: unknown[] = [];
    while (this.pos < this.input.length) {
      this.skipWsAndComments();
      if (this.peek() === "]") {
        this.pos++;
        return items;
      }
      items.push(this.parseValue());
      this.skipWsAndComments();
      if (this.peek() === ",") {
        this.pos++;
      }
    }
    throw this.error('Unterminated array — expected "]".');
  }

  private parseKey(): string {
    if (this.peek() === '"') {
      return this.parseQuotedString();
    }
    const start = this.pos;
    while (this.pos < this.input.length) {
      const ch = this.input[this.pos]!;
      if (/[a-zA-Z0-9_.\-/]/.test(ch)) {
        this.pos++;
      } else {
        break;
      }
    }
    const key = this.input.slice(start, this.pos);
    if (!key) {
      throw this.error(`Expected object key, found "${this.peek() || "EOF"}".`);
    }
    return key;
  }

  private parseValue(): unknown {
    this.skipWsAndComments();
    const ch = this.peek();
    if (ch === "{") return this.parseObject();
    if (ch === "[") return this.parseArray();
    if (ch === '"' && this.peek(1) === '"' && this.peek(2) === '"') {
      return this.parseTripleQuotedString();
    }
    if (ch === '"') return this.parseQuotedString();

    const start = this.pos;
    while (this.pos < this.input.length) {
      const c = this.input[this.pos]!;
      if (c === "," || c === "}" || c === "]" || c === "\n" || c === "\r" || c === "#") break;
      if (c === "/" && this.peek(1) === "/") break;
      this.pos++;
    }
    const raw = this.input.slice(start, this.pos).trim();
    if (!raw) throw this.error("Expected value.");
    if (raw === "true") return true;
    if (raw === "false") return false;
    if (raw === "null") return null;
    if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
    return raw;
  }

  private parseTripleQuotedString(): string {
    this.pos += 3;
    const endIdx = this.input.indexOf('"""', this.pos);
    if (endIdx === -1) {
      throw this.error('Unterminated triple-quoted string (expected """).');
    }
    const raw = this.input.slice(this.pos, endIdx);
    this.pos = endIdx + 3;
    return raw.replace(/^\r?\n/, "").trimEnd();
  }

  private parseQuotedString(): string {
    this.expect('"');
    let out = "";
    while (this.pos < this.input.length) {
      const ch = this.input[this.pos++]!;
      if (ch === '"') return out;
      if (ch === "\\") {
        const next = this.input[this.pos++];
        if (next === '"') out += '"';
        else if (next === "\\") out += "\\";
        else if (next === "n") out += "\n";
        else if (next === "r") out += "\r";
        else if (next === "t") out += "\t";
        else if (next === "u") {
          const hex = this.input.slice(this.pos, this.pos + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw this.error("Invalid unicode escape.");
          out += String.fromCharCode(parseInt(hex, 16));
          this.pos += 4;
        } else {
          out += next ?? "";
        }
      } else {
        out += ch;
      }
    }
    throw this.error("Unterminated quoted string.");
  }

  private expect(expected: string): void {
    if (this.input[this.pos] !== expected) {
      throw this.error(`Expected "${expected}", found "${this.peek() || "EOF"}".`);
    }
    this.pos++;
  }
}

function applySubstitutions(value: unknown, replacements: Record<string, string>): unknown {
  if (typeof value === "string") {
    return value.replace(/\$\{([a-zA-Z0-9_.-]+)\}/g, (match, key: string) => {
      const normalized = key
        .replace(/^commondefs\.replacement_strings\./, "")
        .replace(/^replacement_strings\./, "");
      if (Object.prototype.hasOwnProperty.call(replacements, normalized)) {
        return replacements[normalized]!;
      }
      return match;
    });
  }
  if (Array.isArray(value)) {
    return value.map((item) => applySubstitutions(item, replacements));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = applySubstitutions(v, replacements);
    }
    return out;
  }
  return value;
}

export function parseNeuroSanHocon(hocon: string): Record<string, unknown> {
  const parser = new HoconParser(hocon);
  const raw = parser.parseRoot();
  const commondefs = raw.commondefs as { replacement_strings?: Record<string, unknown> } | undefined;
  const replacements: Record<string, string> = {};
  if (commondefs?.replacement_strings && typeof commondefs.replacement_strings === "object") {
    for (const [k, v] of Object.entries(commondefs.replacement_strings)) {
      if (typeof v === "string") replacements[k] = v;
    }
  }
  return applySubstitutions(raw, replacements) as Record<string, unknown>;
}

// -----------------------------------------------------------------------------
// Generator: Studio Draft -> Resolved Neuro SAN JSON, Links JSON & HOCON
// -----------------------------------------------------------------------------

export function buildResolvedNetworkFromDraft(
  slug: string,
  title: string,
  description: string,
  draft: NetworkDraftDefinition,
  version = "0.1.0",
): ResolvedNetwork {
  // Neuro SAN convention: front_man MUST be the first entry in `tools`.
  const orderedAgents = [
    ...draft.agents.filter((a) => a.name === draft.frontAgent),
    ...draft.agents.filter((a) => a.name !== draft.frontAgent),
  ];

  const tools = orderedAgents.map((agent) => {
    const combinedTools = [
      ...agent.delegatesTo,
      ...agent.mcpToolRefs.map((ref) => (ref.startsWith("mcp:") ? ref : `mcp:${ref}`)),
      ...agent.peerRefs.map((ref) => (ref.startsWith("peer:") ? ref : `peer:${ref}`)),
    ];
    return {
      name: agent.name,
      function: {
        description: agent.description,
        parameters: agent.inputSchema,
      },
      instructions: agent.instructions,
      command: agent.command || undefined,
      tools: Array.from(new Set(combinedTools)),
      ...(agent.outputSchema ? { output_schema: agent.outputSchema } : {}),
      model_preference: agent.modelTier,
      allow: {
        timeout_seconds: agent.timeoutSeconds,
        max_invocations: agent.maxInvocations,
        private_context_policy: agent.privateContextPolicy,
        private_context_keys: agent.privateContextPolicy === "allowlist" ? agent.privateContextKeys : [],
      },
    };
  });

  const payload = {
    metadata: {
      name: slug,
      title,
      description,
      tags: draft.tags,
      version,
      license: draft.license,
    },
    ...(Object.keys(draft.commonReplacements).length > 0
      ? { commondefs: { replacement_strings: draft.commonReplacements } }
      : {}),
    llm_config: {
      tier: draft.modelTier,
      temperature: draft.temperature,
      max_tokens: draft.maxTokens,
    },
    max_steps: draft.maxSteps,
    max_iterations: draft.maxIterations,
    max_execution_seconds: draft.maxExecutionSeconds,
    max_attempts: draft.maxAttempts,
    ...(draft.slyDataSchema ? { sly_data_schema: draft.slyDataSchema } : {}),
    tools,
  };

  return ResolvedNetworkSchema.parse(payload);
}

export function buildLinksManifestFromDraft(slug: string, draft: NetworkDraftDefinition): LinksManifest | null {
  const mcpList = draft.mcpServers ?? [];
  if (draft.peers.length === 0 && mcpList.length === 0) return null;
  const peers: LinksManifest["peers"] = {};
  for (const peer of draft.peers) {
    peers[peer.alias] = {
      manifest_url: peer.manifestUrl,
      network_name: peer.networkName,
      description: peer.description || undefined,
      requires_consent: peer.requiresConsent,
    };
  }
  const mcp_servers: NonNullable<LinksManifest["mcp_servers"]> = {};
  for (const server of mcpList) {
    mcp_servers[server.alias] = {
      url: server.url,
      description: server.description || undefined,
      ...(server.allowedTools.length > 0 ? { allowed_tools: server.allowedTools } : {}),
      allow_writes: server.allowWrites,
    };
  }
  return LinksManifestSchema.parse({
    spec_profile: WWAW_SPEC_PROFILE,
    network: slug,
    peers,
    ...(Object.keys(mcp_servers).length > 0 ? { mcp_servers } : {}),
  });
}

function escapeHoconValue(value: unknown, indent = 0): string {
  const pad = "  ".repeat(indent);
  const nextPad = "  ".repeat(indent + 1);
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  if (typeof value === "string") {
    if (value.includes("\n") && !value.includes('"""')) {
      return `"""\n${value}\n${pad}"""`;
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const items = value.map((v) => `${nextPad}${escapeHoconValue(v, indent + 1)}`);
    return `[\n${items.join(",\n")}\n${pad}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return "{}";
    const lines = entries.map(([k, v]) => {
      const key = /^[a-zA-Z0-9_-]+$/.test(k) ? k : JSON.stringify(k);
      return `${nextPad}${key}: ${escapeHoconValue(v, indent + 1)}`;
    });
    return `{\n${lines.join("\n")}\n${pad}}`;
  }
  return JSON.stringify(String(value));
}

export function generateNeuroSanHocon(resolved: ResolvedNetwork): string {
  const header = [
    "// Generated by AgentMesh Studio — Neuro SAN compatible HOCON",
    "// Pure declarative definition: NO provider API keys or credentials belong here.",
    "",
  ].join("\n");
  return header + escapeHoconValue(resolved, 0) + "\n";
}

// -----------------------------------------------------------------------------
// Deep Graph & Security Validator (cycles, delegation depth, refs, secrets)
// -----------------------------------------------------------------------------

function scanForInlineSecrets(obj: unknown, issues: NetworkValidationIssue[], path = "$"): void {
  if (typeof obj === "string") {
    for (const pat of SECRET_TEXT_PATTERNS) {
      if (pat.regex.test(obj)) {
        issues.push({
          severity: "error",
          code: "INLINE_SECRET_DETECTED",
          message: `Possible ${pat.label} found in ${path}. Remove credentials from agent definitions.`,
        });
      }
    }
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => scanForInlineSecrets(v, issues, `${path}[${i}]`));
    return;
  }
  if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      scanForInlineSecrets(v, issues, `${path}.${k}`);
    }
  }
}

export function validateResolvedNetworkGraph(
  input: unknown,
  options?: { maxDelegationDepth?: number; knownPeers?: string[] },
): { result: NetworkValidationResult; normalized: ResolvedNetwork | null } {
  const maxDepth = options?.maxDelegationDepth ?? 3;
  const knownPeers = new Set(options?.knownPeers ?? []);
  const issues: NetworkValidationIssue[] = [];

  const parsed = ResolvedNetworkSchema.safeParse(input);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      issues.push({
        severity: "error",
        code: "SCHEMA_INVALID",
        message: `${issue.path.join(".") || "root"}: ${issue.message}`,
      });
    }
    return {
      normalized: null,
      result: {
        valid: false,
        frontAgent: null,
        agentCount: 0,
        edgeCount: 0,
        maxDetectedDepth: 0,
        issues,
        checksumSha256: null,
      },
    };
  }

  const network = parsed.data;
  const frontAgent = network.tools[0]!.name;
  const agentNames = new Set(network.tools.map((a) => a.name));
  const adjacency = new Map<string, string[]>();
  let edgeCount = 0;

  for (const agent of network.tools) {
    const internalTargets: string[] = [];
    for (const toolRef of agent.tools) {
      if (toolRef.startsWith("mcp:")) {
        edgeCount++;
        continue;
      }
      if (toolRef.startsWith("peer:")) {
        const peerAlias = toolRef.slice(5);
        edgeCount++;
        if (knownPeers.size > 0 && !knownPeers.has(peerAlias)) {
          issues.push({
            severity: "warning",
            code: "PEER_LINK_UNDECLARED",
            agent: agent.name,
            message: `Agent "${agent.name}" references peer "${peerAlias}" without a links.json entry.`,
          });
        }
        continue;
      }
      if (agentNames.has(toolRef)) {
        internalTargets.push(toolRef);
        edgeCount++;
      } else {
        issues.push({
          severity: "error",
          code: "UNKNOWN_TOOL_REF",
          agent: agent.name,
          message: `Agent "${agent.name}" delegates to unknown target "${toolRef}". Prefix external tools with "mcp:" or peer networks with "peer:".`,
        });
      }
    }
    adjacency.set(agent.name, internalTargets);

    if (!agent.function?.description) {
      issues.push({
        severity: "warning",
        code: "MISSING_DESCRIPTION",
        agent: agent.name,
        message: `Agent "${agent.name}" is missing function.description.`,
      });
    }
    if (!agent.instructions || agent.instructions.trim().length < 10) {
      issues.push({
        severity: "warning",
        code: "WEAK_INSTRUCTIONS",
        agent: agent.name,
        message: `Agent "${agent.name}" has very short or empty instructions.`,
      });
    }
  }

  // Cycle detection & max depth from front_man
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  let hasCycle = false;
  let maxDetectedDepth = 0;

  function dfs(node: string, depth: number) {
    color.set(node, GRAY);
    if (depth > maxDetectedDepth) maxDetectedDepth = depth;
    for (const next of adjacency.get(node) ?? []) {
      const state = color.get(next) ?? WHITE;
      if (state === GRAY) {
        hasCycle = true;
        issues.push({
          severity: "error",
          code: "DELEGATION_CYCLE",
          agent: node,
          message: `Delegation cycle detected involving "${node}" -> "${next}".`,
        });
      } else if (state === WHITE) {
        dfs(next, depth + 1);
      } else {
        // Re-check depth on DAG diamond paths safely without infinite recursion
        if (depth + 1 > maxDetectedDepth) maxDetectedDepth = depth + 1;
      }
    }
    color.set(node, BLACK);
  }

  dfs(frontAgent, 0);

  if (!hasCycle && maxDetectedDepth > maxDepth) {
    issues.push({
      severity: "error",
      code: "DELEGATION_DEPTH_EXCEEDED",
      message: `Delegation depth ${maxDetectedDepth} exceeds configured limit of ${maxDepth}.`,
    });
  }

  // Scan for unreachable agents from front_man
  for (const agent of network.tools) {
    if (!color.has(agent.name)) {
      issues.push({
        severity: "warning",
        code: "UNREACHABLE_AGENT",
        agent: agent.name,
        message: `Agent "${agent.name}" is not reachable from front agent "${frontAgent}".`,
      });
    }
  }

  scanForInlineSecrets(network, issues);

  if (network.sly_data_schema) {
    issues.push({
      severity: "warning",
      code: "PRIVATE_CONTEXT_SCHEMA_PRESENT",
      message:
        "Network declares sly_data_schema. Runtime enforces deny-by-default stripping on cross-origin peer calls.",
    });
  }

  const hasErrors = issues.some((i) => i.severity === "error");
  return {
    normalized: hasErrors ? null : network,
    result: {
      valid: !hasErrors,
      frontAgent,
      agentCount: network.tools.length,
      edgeCount,
      maxDetectedDepth,
      issues,
      checksumSha256: null,
    },
  };
}

export function compileHoconNetwork(
  hocon: string,
  maxDelegationDepth = 3,
): { normalized: ResolvedNetwork | null; result: NetworkValidationResult } {
  try {
    const parsedObj = parseNeuroSanHocon(hocon);
    return validateResolvedNetworkGraph(parsedObj, { maxDelegationDepth });
  } catch (err) {
    return {
      normalized: null,
      result: {
        valid: false,
        frontAgent: null,
        agentCount: 0,
        edgeCount: 0,
        maxDetectedDepth: 0,
        issues: [
          {
            severity: "error",
            code: "HOCON_PARSE_ERROR",
            message: err instanceof Error ? err.message : "Failed to parse HOCON.",
          },
        ],
        checksumSha256: null,
      },
    };
  }
}
