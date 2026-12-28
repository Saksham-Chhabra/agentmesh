export interface PlaygroundTurn {
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  modelId?: string;
  chargedMicrocredits?: number;
  coveredBySubscription?: boolean;
}

export interface PlaygroundThread {
  id: string;
  title: string;
  mode: "browser" | "hosted";
  networkSlug: string;
  manifestUrl: string;
  modelId: string;
  createdAt: string;
  updatedAt: string;
  turns: PlaygroundTurn[];
}

const MAX_THREADS = 60;

function storageKey(userId: string): string {
  return `agentmesh_playground_history_v1:${userId || "guest"}`;
}

export function loadPlaygroundHistory(userId: string): PlaygroundThread[] {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed as PlaygroundThread[];
  } catch {
    return [];
  }
}

export function savePlaygroundHistory(userId: string, threads: PlaygroundThread[]): void {
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(threads.slice(0, MAX_THREADS)));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function makeThreadTitle(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, " ");
  if (!clean) return "Untitled chat";
  return clean.length > 56 ? `${clean.slice(0, 56)}…` : clean;
}

export function upsertPlaygroundTurn(
  threads: PlaygroundThread[],
  input: {
    threadId: string;
    mode: "browser" | "hosted";
    networkSlug: string;
    manifestUrl: string;
    modelId: string;
    userPrompt: string;
    assistantOutput: string;
    chargedMicrocredits?: number;
    coveredBySubscription?: boolean;
  },
): PlaygroundThread[] {
  const now = new Date().toISOString();
  const newTurns: PlaygroundTurn[] = [
    { role: "user", content: input.userPrompt, createdAt: now },
    {
      role: "assistant",
      content: input.assistantOutput,
      createdAt: now,
      modelId: input.modelId,
      chargedMicrocredits: input.chargedMicrocredits,
      coveredBySubscription: input.coveredBySubscription,
    },
  ];

  const existingIdx = threads.findIndex((t) => t.id === input.threadId);
  if (existingIdx >= 0) {
    const existing = threads[existingIdx]!;
    const updated: PlaygroundThread = {
      ...existing,
      networkSlug: input.networkSlug || existing.networkSlug,
      manifestUrl: input.manifestUrl || existing.manifestUrl,
      modelId: input.modelId || existing.modelId,
      updatedAt: now,
      turns: [...existing.turns, ...newTurns],
    };
    const rest = threads.filter((t) => t.id !== input.threadId);
    return [updated, ...rest].slice(0, MAX_THREADS);
  }

  const created: PlaygroundThread = {
    id: input.threadId,
    title: makeThreadTitle(input.userPrompt),
    mode: input.mode,
    networkSlug: input.networkSlug,
    manifestUrl: input.manifestUrl,
    modelId: input.modelId,
    createdAt: now,
    updatedAt: now,
    turns: newTurns,
  };
  return [created, ...threads].slice(0, MAX_THREADS);
}
