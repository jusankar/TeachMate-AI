import React from 'react';
import type { VisualDiagram } from '../types/teachmate';

interface Props {
  diagram: VisualDiagram;
}

export const DiagramRenderer: React.FC<Props> = ({ diagram }) => {
  const nodes = diagram.nodes || [];
  const edges = diagram.edges || [];

  // Group nodes by layer for crisp layered layout
  const layersMap = new Map<number, typeof nodes>();
  nodes.forEach((n) => {
    const l = typeof n.layer === 'number' ? n.layer : 0;
    const arr = layersMap.get(l) || [];
    arr.push(n);
    layersMap.set(l, arr);
  });

  const sortedLayers = Array.from(layersMap.keys()).sort((a, b) => a - b);
  const maxCols = Math.max(1, ...Array.from(layersMap.values()).map((arr) => arr.length));

  const nodeW = 190;
  const nodeH = 62;
  const gapX = 42;
  const gapY = 64;
  const padX = 32;
  const padY = 28;

  const svgWidth = Math.max(540, padX * 2 + maxCols * nodeW + Math.max(0, maxCols - 1) * gapX);
  const svgHeight = Math.max(
    180,
    padY * 2 + sortedLayers.length * nodeH + Math.max(0, sortedLayers.length - 1) * gapY
  );

  const positions = new Map<string, { x: number; y: number }>();
  sortedLayers.forEach((layerNum, layerIdx) => {
    const rowNodes = layersMap.get(layerNum) || [];
    const rowWidth = rowNodes.length * nodeW + Math.max(0, rowNodes.length - 1) * gapX;
    const startX = (svgWidth - rowWidth) / 2;
    const y = padY + layerIdx * (nodeH + gapY);
    rowNodes.forEach((node, idx) => {
      positions.set(node.id, {
        x: startX + idx * (nodeW + gapX),
        y,
      });
    });
  });

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {diagram.title}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {diagram.diagramType.replace('_', ' ')} diagram
          </p>
        </div>
      </div>
      <div className="p-4 overflow-x-auto bg-slate-50/60 dark:bg-slate-950/60">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto min-w-[480px] max-h-[380px]"
          role="img"
          aria-label={diagram.title}
        >
          <defs>
            <marker
              id="tm-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" className="fill-indigo-500 dark:fill-indigo-400" />
            </marker>
          </defs>

          {edges.map((edge, idx) => {
            const fromPos = positions.get(edge.from);
            const toPos = positions.get(edge.to);
            if (!fromPos || !toPos) return null;

            const x1 = fromPos.x + nodeW / 2;
            const y1 = fromPos.y + nodeH;
            const x2 = toPos.x + nodeW / 2;
            const y2 = toPos.y;
            const sameRow = Math.abs(fromPos.y - toPos.y) < 10;

            const startX = sameRow ? (fromPos.x < toPos.x ? fromPos.x + nodeW : fromPos.x) : x1;
            const startY = sameRow ? fromPos.y + nodeH / 2 : y1;
            const endX = sameRow ? (fromPos.x < toPos.x ? toPos.x : toPos.x + nodeW) : x2;
            const endY = sameRow ? toPos.y + nodeH / 2 : y2;

            const midX = (startX + endX) / 2;
            const midY = (startY + endY) / 2;

            return (
              <g key={`${edge.from}-${edge.to}-${idx}`}>
                <line
                  x1={startX}
                  y1={startY}
                  x2={endX}
                  y2={endY}
                  strokeWidth="1.75"
                  markerEnd="url(#tm-arrow)"
                  className="stroke-indigo-400 dark:stroke-indigo-500"
                />
                {edge.label && (
                  <g>
                    <rect
                      x={midX - Math.min(70, edge.label.length * 3.5 + 8)}
                      y={midY - 10}
                      width={Math.min(140, edge.label.length * 7 + 16)}
                      height={18}
                      rx={4}
                      className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700"
                      strokeWidth="1"
                    />
                    <text
                      x={midX}
                      y={midY + 2}
                      textAnchor="middle"
                      className="fill-slate-600 dark:fill-slate-300 text-[10px] font-medium"
                    >
                      {edge.label.slice(0, 22)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {nodes.map((node) => {
            const pos = positions.get(node.id);
            if (!pos) return null;
            return (
              <g key={node.id} transform={`translate(${pos.x}, ${pos.y})`}>
                <rect
                  width={nodeW}
                  height={nodeH}
                  rx={8}
                  strokeWidth="1.25"
                  className="fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700"
                />
                <text
                  x={nodeW / 2}
                  y={node.subtitle ? 26 : 35}
                  textAnchor="middle"
                  className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold"
                >
                  {node.label.length > 24 ? `${node.label.slice(0, 22)}…` : node.label}
                </text>
                {node.subtitle && (
                  <text
                    x={nodeW / 2}
                    y={44}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px]"
                  >
                    {node.subtitle.length > 28 ? `${node.subtitle.slice(0, 26)}…` : node.subtitle}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {diagram.caption && (
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
          {diagram.caption}
        </div>
      )}
    </div>
  );
};
