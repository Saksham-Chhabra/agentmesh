import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { LayoutGrid, Link2, MousePointerClick, Trash2 } from "lucide-react";
import type { NetworkAgentNode, NetworkValidationIssue } from "../api";

interface PositionedNode {
  agent: NetworkAgentNode;
  x: number;
  y: number;
  isFront: boolean;
  hasError: boolean;
  hasWarning: boolean;
}

const NODE_W = 216;
const NODE_H = 92;
const GRID_SNAP = 8;

function snap(val: number): number {
  return Math.round(val / GRID_SNAP) * GRID_SNAP;
}

function computeAutoLayout(
  agents: NetworkAgentNode[],
  frontAgent: string,
): Map<string, { x: number; y: number }> {
  const byName = new Map(agents.map((a) => [a.name, a]));
  const levelMap = new Map<string, number>();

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
  const canvasW = Math.max(780, maxCols * (NODE_W + 52) + 80);

  const pos = new Map<string, { x: number; y: number }>();
  const sortedLevels = Array.from(rows.keys()).sort((a, b) => a - b);

  sortedLevels.forEach((lvl, rowIdx) => {
    const rowAgents = rows.get(lvl) ?? [];
    const rowWidth = rowAgents.length * NODE_W + (rowAgents.length - 1) * 52;
    const startX = (canvasW - rowWidth) / 2;
    const y = 44 + rowIdx * (NODE_H + 84);
    rowAgents.forEach((agent, colIdx) => {
      pos.set(agent.name, { x: snap(startX + colIdx * (NODE_W + 52)), y: snap(y) });
    });
  });

  return pos;
}

function findCycleEdges(agents: NetworkAgentNode[]): Set<string> {
  const byName = new Map(agents.map((a) => [a.name, a]));
  const state = new Map<string, 0 | 1 | 2>();
  const cycleEdges = new Set<string>();

  function dfs(name: string) {
    state.set(name, 1);
    const node = byName.get(name);
    if (node) {
      for (const next of node.delegatesTo) {
        if (!byName.has(next)) continue;
        const st = state.get(next) ?? 0;
        if (st === 1) {
          cycleEdges.add(`${name}->${next}`);
        } else if (st === 0) {
          dfs(next);
        }
      }
    }
    state.set(name, 2);
  }

  for (const agent of agents) {
    if ((state.get(agent.name) ?? 0) === 0) dfs(agent.name);
  }
  return cycleEdges;
}

export function NetworkGraph({
  agents,
  frontAgent,
  selectedName,
  issues = [],
  onSelect,
  onMoveNode,
  onToggleEdge,
  onAutoLayout,
}: {
  agents: NetworkAgentNode[];
  frontAgent: string;
  selectedName: string;
  issues?: NetworkValidationIssue[];
  onSelect: (name: string) => void;
  onMoveNode?: (name: string, pos: { x: number; y: number }) => void;
  onToggleEdge?: (source: string, target: string) => void;
  onAutoLayout?: () => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [draggingNode, setDraggingNode] = useState<{
    name: string;
    offsetX: number;
    offsetY: number;
    startSvgX: number;
    startSvgY: number;
    curX: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  const [connecting, setConnecting] = useState<{
    from: string;
    startClientX: number;
    startClientY: number;
    dragging: boolean;
  } | null>(null);

  const [cursorSvg, setCursorSvg] = useState<{ x: number; y: number } | null>(null);
  const [hoverTarget, setHoverTarget] = useState<string | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<string | null>(null);

  const { nodes, edges, width, height, cycleEdges, errorNodes } = useMemo(() => {
    const autoPos = computeAutoLayout(agents, frontAgent);
    const errSet = new Set<string>();
    const warnSet = new Set<string>();
    for (const iss of issues) {
      if (!iss.agent) continue;
      if (iss.severity === "error") errSet.add(iss.agent);
      else warnSet.add(iss.agent);
    }

    const cycleSet = findCycleEdges(agents);
    for (const edgeKey of cycleSet) {
      const [from, to] = edgeKey.split("->");
      if (from) errSet.add(from);
      if (to) errSet.add(to);
    }

    let maxX = 780;
    let maxY = 400;

    const positioned: PositionedNode[] = [];
    const posLookup = new Map<string, PositionedNode>();

    for (const agent of agents) {
      const fallback = autoPos.get(agent.name) ?? { x: 40, y: 40 };
      const base = agent.position ?? fallback;
      const isDragged = draggingNode?.name === agent.name;
      const x = isDragged ? draggingNode.curX : base.x;
      const y = isDragged ? draggingNode.curY : base.y;

      maxX = Math.max(maxX, x + NODE_W + 72);
      maxY = Math.max(maxY, y + NODE_H + 72);

      const pn: PositionedNode = {
        agent,
        x,
        y,
        isFront: agent.name === frontAgent,
        hasError: errSet.has(agent.name),
        hasWarning: warnSet.has(agent.name),
      };
      positioned.push(pn);
      posLookup.set(agent.name, pn);
    }

    const edgeList: Array<{ from: PositionedNode; to: PositionedNode; key: string; isError: boolean }> = [];
    for (const agent of agents) {
      const from = posLookup.get(agent.name);
      if (!from) continue;
      for (const target of agent.delegatesTo) {
        const to = posLookup.get(target);
        if (to) {
          const key = `${agent.name}->${target}`;
          edgeList.push({ from, to, key, isError: cycleSet.has(key) });
        }
      }
    }

    return {
      nodes: positioned,
      edges: edgeList,
      width: maxX,
      height: maxY,
      cycleEdges: cycleSet,
      errorNodes: errSet,
    };
  }, [agents, frontAgent, issues, draggingNode]);

  /** Uses SVG's exact CTM matrix inverse so cursor coordinates stay pixel-locked under scroll, zoom, or DPI scaling. */
  function clientToSvg(clientX: number, clientY: number): { x: number; y: number } {
    const svg = svgRef.current;
    if (!svg) return { x: clientX, y: clientY };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) {
      const rect = svg.getBoundingClientRect();
      return {
        x: (clientX - rect.left) * (width / Math.max(1, rect.width)),
        y: (clientY - rect.top) * (height / Math.max(1, rect.height)),
      };
    }
    const transformed = pt.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  }

  function hitTestNode(svgX: number, svgY: number, excludeName?: string): PositionedNode | null {
    const pad = 12;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i]!;
      if (excludeName && n.agent.name === excludeName) continue;
      if (svgX >= n.x - pad && svgX <= n.x + NODE_W + pad && svgY >= n.y - pad && svgY <= n.y + NODE_H + pad) {
        return n;
      }
    }
    return null;
  }

  function startNodeDrag(e: ReactPointerEvent<SVGGElement>, node: PositionedNode) {
    if (e.button !== 0) return;
    e.stopPropagation();

    // If sticky click-connect mode is active, clicking another node connects it immediately!
    if (connecting && connecting.from !== node.agent.name) {
      onToggleEdge?.(connecting.from, node.agent.name);
      setConnecting(null);
      setCursorSvg(null);
      setHoverTarget(null);
      return;
    }

    const pt = clientToSvg(e.clientX, e.clientY);
    svgRef.current?.setPointerCapture(e.pointerId);
    setDraggingNode({
      name: node.agent.name,
      offsetX: pt.x - node.x,
      offsetY: pt.y - node.y,
      startSvgX: pt.x,
      startSvgY: pt.y,
      curX: node.x,
      curY: node.y,
      moved: false,
    });
  }

  function startPortConnect(e: ReactPointerEvent<SVGGElement>, node: PositionedNode) {
    if (e.button !== 0) return;
    e.stopPropagation();

    // Toggle off if already connecting from this same port
    if (connecting?.from === node.agent.name && !connecting.dragging) {
      setConnecting(null);
      setCursorSvg(null);
      setHoverTarget(null);
      return;
    }

    const pt = clientToSvg(e.clientX, e.clientY);
    svgRef.current?.setPointerCapture(e.pointerId);
    setConnecting({
      from: node.agent.name,
      startClientX: e.clientX,
      startClientY: e.clientY,
      dragging: false,
    });
    setCursorSvg(pt);
    setHoverTarget(null);
  }

  function handleSvgPointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    const pt = clientToSvg(e.clientX, e.clientY);

    if (connecting) {
      const moved = Math.hypot(e.clientX - connecting.startClientX, e.clientY - connecting.startClientY) > 6;
      if (moved && !connecting.dragging) {
        setConnecting({ ...connecting, dragging: true });
      }
      setCursorSvg(pt);
      const target = hitTestNode(pt.x, pt.y, connecting.from);
      setHoverTarget(target ? target.agent.name : null);
      return;
    }

    if (draggingNode) {
      const moved = draggingNode.moved || Math.hypot(pt.x - draggingNode.startSvgX, pt.y - draggingNode.startSvgY) > 4;
      setDraggingNode({
        ...draggingNode,
        curX: Math.max(16, snap(pt.x - draggingNode.offsetX)),
        curY: Math.max(16, snap(pt.y - draggingNode.offsetY)),
        moved,
      });
    }
  }

  function handleSvgPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    try {
      if (svgRef.current?.hasPointerCapture(e.pointerId)) {
        svgRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore release errors
    }

    if (connecting) {
      const pt = clientToSvg(e.clientX, e.clientY);
      const target = hitTestNode(pt.x, pt.y, connecting.from);
      if (target) {
        onToggleEdge?.(connecting.from, target.agent.name);
        setConnecting(null);
        setCursorSvg(null);
        setHoverTarget(null);
        return;
      }
      // If user dragged and dropped into empty space, cancel cleanly.
      // If user merely clicked the port without dragging, keep sticky click-to-connect active!
      if (connecting.dragging) {
        setConnecting(null);
        setCursorSvg(null);
        setHoverTarget(null);
      }
      return;
    }

    if (draggingNode) {
      if (draggingNode.moved) {
        onMoveNode?.(draggingNode.name, { x: draggingNode.curX, y: draggingNode.curY });
      } else {
        onSelect(draggingNode.name);
      }
      setDraggingNode(null);
    }
  }

  const connectingNode = connecting ? nodes.find((n) => n.agent.name === connecting.from) : null;

  return (
    <div className="panel overflow-hidden rounded-xl">
      {/* Graph Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#0e1013] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#8b93a1]">
          <span className="inline-flex items-center gap-1.5">
            <MousePointerClick className="h-3.5 w-3.5 text-[#b4bac4]" /> Drag box to move
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5 text-[#d8a75c]" /> Drag bottom dot onto another agent
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Trash2 className="h-3.5 w-3.5 text-[#b4bac4]" /> Click edge to remove
          </span>
        </div>
        <div className="flex items-center gap-2">
          {connecting && (
            <button
              type="button"
              onClick={() => {
                setConnecting(null);
                setCursorSvg(null);
                setHoverTarget(null);
              }}
              className="rounded-md px-2.5 py-1 font-mono text-[12px] text-[#e7c489]"
              style={{ backgroundColor: "rgba(216,167,92,0.12)", boxShadow: "0 0 0 1px rgba(216,167,92,0.35)" }}
            >
              From {connecting.from} → click/drop target · Cancel
            </button>
          )}
          {(cycleEdges.size > 0 || errorNodes.size > 0) && (
            <span
              className="rounded-md px-2 py-1 font-mono text-[12px] text-[#e8a3a3]"
              style={{ backgroundColor: "rgba(226,125,125,0.1)", boxShadow: "0 0 0 1px rgba(226,125,125,0.3)" }}
            >
              {errorNodes.size} node{errorNodes.size === 1 ? "" : "s"} flagged
            </span>
          )}
          {onAutoLayout && (
            <button type="button" onClick={onAutoLayout} className="btn-secondary min-h-[30px] px-2.5 text-[12px]">
              <LayoutGrid className="h-3.5 w-3.5" /> Auto-layout
            </button>
          )}
        </div>
      </div>

      {/* SVG Canvas */}
      <div className="overflow-auto bg-[#07080a] p-2">
        <svg
          ref={svgRef}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="mx-auto block select-none touch-none"
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          onPointerCancel={() => {
            setDraggingNode(null);
            setConnecting(null);
            setCursorSvg(null);
            setHoverTarget(null);
          }}
        >
          <defs>
            <marker id="mesh-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#8b93a1" />
            </marker>
            <marker id="mesh-arrow-error" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#e27d7d" />
            </marker>
            <marker id="mesh-arrow-hover" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#d8a75c" />
            </marker>
            <pattern id="mesh-dots" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="1" fill="rgba(255,255,255,0.06)" />
            </pattern>
          </defs>

          <rect
            width={width}
            height={height}
            fill="url(#mesh-dots)"
            onClick={() => {
              if (connecting) {
                setConnecting(null);
                setCursorSvg(null);
                setHoverTarget(null);
              }
            }}
          />

          {/* Existing delegation edges */}
          {edges.map(({ from, to, key, isError }) => {
            const x1 = from.x + NODE_W / 2;
            const y1 = from.y + NODE_H;
            const x2 = to.x + NODE_W / 2;
            const y2 = to.y;
            const curveOffset = Math.max(44, Math.abs(y2 - y1) * 0.5);
            const d =
              y2 >= y1
                ? `M ${x1} ${y1} C ${x1} ${y1 + curveOffset}, ${x2} ${y2 - curveOffset}, ${x2} ${y2 - 2}`
                : `M ${x1} ${y1} C ${x1 + 90} ${y1 + 50}, ${x2 + 90} ${y2 - 50}, ${x2} ${y2 - 2}`;
            const isHovered = hoveredEdge === key;
            const stroke = isHovered ? "#d8a75c" : isError ? "#e27d7d" : "#8b93a1";
            const marker = isHovered
              ? "url(#mesh-arrow-hover)"
              : isError
                ? "url(#mesh-arrow-error)"
                : "url(#mesh-arrow)";

            return (
              <g
                key={key}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredEdge(key)}
                onMouseLeave={() => setHoveredEdge(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleEdge?.(from.agent.name, to.agent.name);
                }}
              >
                <path d={d} fill="none" stroke="transparent" strokeWidth={16} />
                <path
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeOpacity={isHovered ? 1 : isError ? 0.95 : 0.72}
                  strokeWidth={isHovered || isError ? 2.2 : 1.5}
                  strokeDasharray={isError ? "6 4" : undefined}
                  markerEnd={marker}
                />
                {isHovered && (
                  <g transform={`translate(${(x1 + x2) / 2 - 30}, ${(y1 + y2) / 2 - 11})`}>
                    <rect width="60" height="22" rx="6" fill="#1b1e24" stroke="#d8a75c" strokeWidth="1" />
                    <text
                      x="30"
                      y="15"
                      textAnchor="middle"
                      fill="#e7c489"
                      fontSize="10.5"
                      fontWeight="600"
                      fontFamily="Inter, sans-serif"
                    >
                      Remove
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Live drag-to-connect rubber-band line */}
          {connectingNode && cursorSvg && (
            <path
              d={`M ${connectingNode.x + NODE_W / 2} ${connectingNode.y + NODE_H} L ${cursorSvg.x} ${cursorSvg.y}`}
              fill="none"
              stroke="#d8a75c"
              strokeWidth={2.2}
              strokeDasharray="6 4"
              markerEnd="url(#mesh-arrow-hover)"
              pointerEvents="none"
            />
          )}

          {/* Nodes */}
          {nodes.map((node) => {
            const { agent, x, y, isFront, hasError, hasWarning } = node;
            const selected = agent.name === selectedName;
            const isSource = connecting?.from === agent.name;
            const isDropTarget = hoverTarget === agent.name;
            const canAcceptDrop = Boolean(connecting && connecting.from !== agent.name);
            const alreadyConnected = Boolean(
              connecting &&
                agents.find((a) => a.name === connecting.from)?.delegatesTo.includes(agent.name),
            );

            const stroke = isDropTarget
              ? "#d8a75c"
              : hasError
                ? "#e27d7d"
                : isSource
                  ? "#d8a75c"
                  : selected
                    ? "#f1f3f5"
                    : hasWarning
                      ? "#d8a75c"
                      : isFront
                        ? "#b4bac4"
                        : "rgba(255,255,255,0.14)";

            return (
              <g
                key={agent.name}
                transform={`translate(${x}, ${y})`}
                className={canAcceptDrop ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}
                onPointerDown={(e) => startNodeDrag(e, node)}
              >
                {/* Drop zone glow while connecting */}
                {isDropTarget && (
                  <rect
                    x={-4}
                    y={-4}
                    width={NODE_W + 8}
                    height={NODE_H + 8}
                    rx={15}
                    fill="rgba(216,167,92,0.08)"
                    stroke="#d8a75c"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    pointerEvents="none"
                  />
                )}

                <rect
                  width={NODE_W}
                  height={NODE_H}
                  rx={12}
                  fill={selected ? "#1d2128" : "#121418"}
                  stroke={stroke}
                  strokeWidth={selected || hasError || isSource || isDropTarget ? 1.85 : 1}
                />

                {/* Top input port visual */}
                <circle
                  cx={NODE_W / 2}
                  cy={0}
                  r={isDropTarget ? 6 : 4.5}
                  fill={isDropTarget ? "#d8a75c" : canAcceptDrop ? "#232730" : "#171a20"}
                  stroke={isDropTarget || canAcceptDrop ? "#d8a75c" : "#6d7584"}
                  strokeWidth={1.4}
                />

                <text
                  x={14}
                  y={26}
                  fill="#f1f3f5"
                  fontSize="12.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  {agent.name.slice(0, 18)}
                </text>

                {isFront && (
                  <g transform={`translate(${NODE_W - 68}, 11)`}>
                    <rect width="56" height="18" rx="4" fill="rgba(241,243,245,0.12)" />
                    <text
                      x="28"
                      y="12.5"
                      textAnchor="middle"
                      fill="#f1f3f5"
                      fontSize="9.5"
                      fontWeight="600"
                      fontFamily="Inter, sans-serif"
                    >
                      FRONT
                    </text>
                  </g>
                )}

                {hasError && <circle cx={NODE_W - 14} cy={isFront ? 42 : 20} r={4.5} fill="#e27d7d" />}

                <text x={14} y={48} fill="#8b93a1" fontSize="11.5" fontFamily="Inter, sans-serif">
                  {(agent.description || "No description").slice(0, 27)}
                </text>

                <text
                  x={14}
                  y={72}
                  fill="#6d7584"
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  {agent.modelTier} · mcp:{agent.mcpToolRefs.length} · peer:{agent.peerRefs.length}
                </text>

                {isDropTarget && (
                  <g transform={`translate(${NODE_W / 2 - 52}, ${-26})`} pointerEvents="none">
                    <rect width="104" height="20" rx="5" fill="#1b1e24" stroke="#d8a75c" strokeWidth="1" />
                    <text
                      x="52"
                      y="13.5"
                      textAnchor="middle"
                      fill="#e7c489"
                      fontSize="10"
                      fontWeight="600"
                      fontFamily="Inter, sans-serif"
                    >
                      {alreadyConnected ? "Drop to unlink" : "Drop to connect"}
                    </text>
                  </g>
                )}

                {/* Bottom output port — supports BOTH drag-to-connect AND click-to-connect! */}
                <g
                  className="cursor-crosshair"
                  onPointerDown={(e) => startPortConnect(e, node)}
                >
                  <circle cx={NODE_W / 2} cy={NODE_H} r={14} fill="transparent" />
                  <circle
                    cx={NODE_W / 2}
                    cy={NODE_H}
                    r={isSource ? 7 : 6}
                    fill={isSource ? "#d8a75c" : "#1f242d"}
                    stroke={isSource ? "#f1f3f5" : "#d8a75c"}
                    strokeWidth={1.6}
                  />
                  <title>Drag to another agent to connect</title>
                </g>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
