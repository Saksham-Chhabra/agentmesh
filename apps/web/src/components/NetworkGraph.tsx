import { useMemo } from "react";
import type { NetworkAgentNode } from "../api";

interface PositionedNode {
  agent: NetworkAgentNode;
  x: number;
  y: number;
  level: number;
  isFront: boolean;
}

const NODE_W = 196;
const NODE_H = 82;

export function NetworkGraph({
  agents,
  frontAgent,
  selectedName,
  onSelect,
}: {
  agents: NetworkAgentNode[];
  frontAgent: string;
  selectedName: string;
  onSelect: (name: string) => void;
}) {
  const { nodes, edges, width, height } = useMemo(() => {
    const byName = new Map(agents.map((a) => [a.name, a]));
    const levelMap = new Map<string, number>();

    // BFS hierarchical layout from front_man
    const queue: Array<{ name: string; level: number }> = [];
    if (byName.has(frontAgent)) {
      queue.push({ name: frontAgent, level: 0 });
      levelMap.set(frontAgent, 0);
    }

    while (queue.length > 0) {
      const cur = queue.shift()!;
      const node = byName.get(cur.name);
      if (!node) continue;
      for (const target of node.delegatesTo) {
        if (byName.has(target) && !levelMap.has(target)) {
          levelMap.set(target, cur.level + 1);
          queue.push({ name: target, level: cur.level + 1 });
        }
      }
    }

    // Place unreachable nodes cleanly on the bottom row
    const maxLevel = Math.max(0, ...levelMap.values());
    for (const agent of agents) {
      if (!levelMap.has(agent.name)) {
        levelMap.set(agent.name, maxLevel + 1);
      }
    }

    const rows = new Map<number, NetworkAgentNode[]>();
    for (const agent of agents) {
      const lvl = levelMap.get(agent.name) ?? 0;
      const list = rows.get(lvl) ?? [];
      list.push(agent);
      rows.set(lvl, list);
    }

    const maxCols = Math.max(1, ...Array.from(rows.values()).map((r) => r.length));
    const canvasW = Math.max(720, maxCols * (NODE_W + 48) + 64);
    const totalRows = Math.max(1, rows.size);
    const canvasH = Math.max(320, totalRows * (NODE_H + 74) + 64);

    const positioned: PositionedNode[] = [];
    const posLookup = new Map<string, PositionedNode>();
    const sortedLevels = Array.from(rows.keys()).sort((a, b) => a - b);

    sortedLevels.forEach((lvl, rowIdx) => {
      const rowAgents = rows.get(lvl) ?? [];
      const rowWidth = rowAgents.length * NODE_W + (rowAgents.length - 1) * 48;
      const startX = (canvasW - rowWidth) / 2;
      const y = 36 + rowIdx * (NODE_H + 74);

      rowAgents.forEach((agent, colIdx) => {
        const pn: PositionedNode = {
          agent,
          x: startX + colIdx * (NODE_W + 48),
          y,
          level: lvl,
          isFront: agent.name === frontAgent,
        };
        positioned.push(pn);
        posLookup.set(agent.name, pn);
      });
    });

    const edgeList: Array<{ from: PositionedNode; to: PositionedNode; key: string }> = [];
    for (const agent of agents) {
      const from = posLookup.get(agent.name);
      if (!from) continue;
      for (const target of agent.delegatesTo) {
        const to = posLookup.get(target);
        if (to) {
          edgeList.push({ from, to, key: `${agent.name}->${target}` });
        }
      }
    }

    return { nodes: positioned, edges: edgeList, width: canvasW, height: canvasH };
  }, [agents, frontAgent]);

  return (
    <div className="overflow-auto rounded-xl border border-zinc-800/90 bg-[#07070a] p-2">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto block select-none"
      >
        <defs>
          <marker
            id="mesh-arrow"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path d="M0,1 L7,4 L0,7 Z" fill="#8b93a1" />
          </marker>
          <pattern id="mesh-dots" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="rgba(255,255,255,0.06)" />
          </pattern>
        </defs>

        <rect width={width} height={height} fill="url(#mesh-dots)" />

        {edges.map(({ from, to, key }) => {
          const x1 = from.x + NODE_W / 2;
          const y1 = from.y + NODE_H;
          const x2 = to.x + NODE_W / 2;
          const y2 = to.y;
          const midY = (y1 + y2) / 2;
          const d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2 - 2}`;
          return (
            <path
              key={key}
              d={d}
              fill="none"
              stroke="#8b93a1"
              strokeOpacity={0.75}
              strokeWidth={1.5}
              markerEnd="url(#mesh-arrow)"
            />
          );
        })}

        {nodes.map(({ agent, x, y, isFront }) => {
          const selected = agent.name === selectedName;
          return (
            <g
              key={agent.name}
              transform={`translate(${x}, ${y})`}
              className="cursor-pointer"
              onClick={() => onSelect(agent.name)}
            >
              <rect
                width={NODE_W}
                height={NODE_H}
                rx={12}
                fill={selected ? "#1d2128" : "#121418"}
                stroke={selected ? "#f1f3f5" : isFront ? "#b4bac4" : "rgba(255,255,255,0.14)"}
                strokeWidth={selected ? 1.75 : 1}
              />
              <text
                x={14}
                y={24}
                fill="#f4f4f5"
                fontSize="12"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                {agent.name.slice(0, 20)}
              </text>
              {isFront && (
                <g transform={`translate(${NODE_W - 72}, 11)`}>
                  <rect width="60" height="17" rx="4" fill="rgba(241,243,245,0.12)" />
                  <text
                    x="30"
                    y="12"
                    textAnchor="middle"
                    fill="#f1f3f5"
                    fontSize="9"
                    fontWeight="600"
                    fontFamily="Inter, sans-serif"
                  >
                    FRONT MAN
                  </text>
                </g>
              )}
              <text x={14} y={44} fill="#a1a1aa" fontSize="10.5" fontFamily="Inter, sans-serif">
                {(agent.description || "No description").slice(0, 28)}
              </text>
              <text x={14} y={66} fill="#71717a" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                tier:{agent.modelTier} · mcp:{agent.mcpToolRefs.length} · peer:{agent.peerRefs.length}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
