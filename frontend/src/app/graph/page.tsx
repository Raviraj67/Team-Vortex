'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import {
  FileText,
  Maximize2,
  Network,
  RefreshCw,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ForceGraphMethods } from 'react-force-graph-2d';
import { echoApi, SANDBOX_DATA } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { GraphEdgeItem, GraphNodeItem } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LatticeLoader } from '@/components/reactbits/SafeClientEffects';

const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center">
      <LatticeLoader label="Initializing force graph" pattern="orbit" color="#e07a38" />
    </div>
  ),
});

const NODE_COLORS: Record<string, string> = {
  Person: '#34a875',
  Project: '#e4e4e7',
  Decision: '#e07a38',
  Issue: '#dc4e42',
  Date: '#d99b26',
};

const RELATION_COLORS: Record<string, string> = {
  SOLVED_BY: 'rgba(52, 168, 117, 0.7)',
  SUPERSEDES: 'rgba(217, 155, 38, 0.85)',
  CONTRADICTS: 'rgba(220, 78, 66, 0.9)',
};

const NODE_TYPES = ['Person', 'Project', 'Decision', 'Issue', 'Date'] as const;
const RELATIONS = ['SOLVED_BY', 'SUPERSEDES', 'CONTRADICTS'] as const;

type SimNode = GraphNodeItem & { x?: number; y?: number };

export default function KnowledgeGraphPage() {
  const { apiBaseUrl, token, demoMode } = useAuth();
  const fgRef = useRef<ForceGraphMethods | undefined>(undefined);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 560 });

  const [enabledTypes, setEnabledTypes] = useState<Record<string, boolean>>({
    Person: true,
    Project: true,
    Decision: true,
    Issue: true,
    Date: true,
  });
  const [enabledRelations, setEnabledRelations] = useState<Record<string, boolean>>({
    SOLVED_BY: true,
    SUPERSEDES: true,
    CONTRADICTS: true,
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedNode, setSelectedNode] = useState<GraphNodeItem | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setDimensions({
        width: Math.max(320, el.clientWidth),
        height: Math.max(420, el.clientHeight),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const graphQuery = useQuery({
    queryKey: ['graph', apiBaseUrl, token, demoMode],
    queryFn: async () => {
      if (demoMode && !token) return SANDBOX_DATA.graph;
      if (!token) return null;
      return echoApi.graph({ baseUrl: apiBaseUrl, token });
    },
    retry: false,
  });

  const rawGraph = graphQuery.data;

  const filteredData = useMemo(() => {
    if (!rawGraph) return { nodes: [] as SimNode[], links: [] as GraphEdgeItem[] };
    const q = searchTerm.trim().toLowerCase();

    const allowedNodes = rawGraph.nodes.filter((n) => {
      const typeOk = enabledTypes[n.type] ?? true;
      const searchOk = !q || n.name.toLowerCase().includes(q) || n.type.toLowerCase().includes(q);
      return typeOk && searchOk;
    });
    const allowedIds = new Set(allowedNodes.map((n) => n.id));

    const allowedLinks = rawGraph.links
      .filter((l) => {
        const relOk = enabledRelations[l.relation] ?? true;
        return relOk && allowedIds.has(l.source) && allowedIds.has(l.target);
      })
      .map((l) => ({ ...l }));

    return {
      nodes: allowedNodes.map((n) => ({ ...n })),
      links: allowedLinks,
    };
  }, [rawGraph, enabledTypes, enabledRelations, searchTerm]);

  const connectedEdges = useMemo(() => {
    if (!selectedNode || !rawGraph) return [];
    return rawGraph.links.filter(
      (l) => l.source === selectedNode.id || l.target === selectedNode.id
    );
  }, [selectedNode, rawGraph]);

  const paintNode = useCallback(
    (nodeObj: object, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const node = nodeObj as SimNode;
      const x = node.x ?? 0;
      const y = node.y ?? 0;
      const color = NODE_COLORS[node.type] || '#a1a1aa';
      const isSelected = selectedNode?.id === node.id;
      const radius = isSelected ? 8.5 : 6;

      ctx.beginPath();
      ctx.arc(x, y, radius + 3.5, 0, 2 * Math.PI, false);
      ctx.fillStyle = isSelected ? `${color}44` : `${color}1c`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI, false);
      ctx.fillStyle = color;
      ctx.fill();
      if (isSelected) {
        ctx.lineWidth = 2 / globalScale;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }

      const fontSize = Math.max(10, 12 / globalScale);
      ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(244, 244, 245, 0.9)';
      ctx.fillText(node.name, x, y + radius + 3);
    },
    [selectedNode]
  );

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Badge variant="default">
            <Network className="h-3 w-3" />
            react-force-graph-2d
          </Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Organizational Knowledge Graph
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Interactive provenance-linked graph across Employees, Projects, Decisions, and Issues.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => graphQuery.refetch()}
            disabled={graphQuery.isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${graphQuery.isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => fgRef.current?.zoomToFit(400, 48)}
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Fit Graph
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter nodes..."
              className="h-9 pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {NODE_TYPES.map((t) => {
              const active = enabledTypes[t];
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setEnabledTypes((prev) => ({ ...prev, [t]: !prev[t] }))}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'border-white/20 bg-white/[0.08] text-white'
                      : 'border-white/5 bg-transparent text-zinc-500'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: NODE_COLORS[t] }}
                  />
                  {t}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {RELATIONS.map((rel) => {
              const active = enabledRelations[rel];
              return (
                <button
                  key={rel}
                  type="button"
                  onClick={() =>
                    setEnabledRelations((prev) => ({ ...prev, [rel]: !prev[rel] }))
                  }
                  className={`rounded-md border px-2.5 py-1 font-mono text-[10px] transition cursor-pointer ${
                    active
                      ? 'border-[#e07a38]/40 bg-[#e07a38]/12 text-[#f09b63]'
                      : 'border-white/5 text-zinc-500'
                  }`}
                >
                  {rel}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="relative overflow-hidden lg:col-span-8">
          <div ref={containerRef} className="relative h-[560px] w-full bg-[#090a0c]">
            {!rawGraph && !graphQuery.isLoading ? (
              <div className="flex h-full flex-col items-center justify-center space-y-2 p-6 text-center">
                <Network className="h-10 w-10 text-zinc-600" />
                <p className="text-sm font-medium text-zinc-300">
                  Connect a token or enable Sandbox Preview to render the Knowledge Graph.
                </p>
              </div>
            ) : filteredData.nodes.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center space-y-2 p-6 text-center">
                <Network className="h-10 w-10 text-zinc-600" />
                <p className="text-sm text-zinc-400">
                  {graphQuery.isLoading
                    ? 'Loading graph nodes...'
                    : 'No graph nodes match the active filters.'}
                </p>
              </div>
            ) : (
              <ForceGraph2D
                ref={fgRef}
                width={dimensions.width}
                height={dimensions.height}
                graphData={filteredData}
                backgroundColor="#090a0c"
                nodeCanvasObject={paintNode}
                nodePointerAreaPaint={(nodeObj, color, ctx) => {
                  const n = nodeObj as SimNode;
                  ctx.fillStyle = color;
                  ctx.beginPath();
                  ctx.arc(n.x ?? 0, n.y ?? 0, 12, 0, 2 * Math.PI, false);
                  ctx.fill();
                }}
                linkColor={(linkObj) => {
                  const l = linkObj as GraphEdgeItem;
                  return RELATION_COLORS[l.relation] || 'rgba(161, 161, 170, 0.45)';
                }}
                linkWidth={(linkObj) => {
                  const l = linkObj as GraphEdgeItem;
                  return l.relation === 'CONTRADICTS' || l.relation === 'SUPERSEDES' ? 2.2 : 1.3;
                }}
                linkDirectionalArrowLength={5}
                linkDirectionalArrowRelPos={1}
                linkLabel={(linkObj) => {
                  const l = linkObj as GraphEdgeItem;
                  return `${l.source_name} —[${l.relation}]→ ${l.target_name} (${l.title})`;
                }}
                onNodeClick={(nodeObj) => {
                  const n = nodeObj as GraphNodeItem;
                  setSelectedNode(n);
                }}
              />
            )}

            <div className="absolute bottom-3 right-3 flex gap-1.5">
              <Button
                size="icon"
                variant="secondary"
                onClick={() => {
                  const z = fgRef.current?.zoom();
                  if (typeof z === 'number') fgRef.current?.zoom(z * 1.25, 250);
                }}
                aria-label="Zoom in"
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="secondary"
                onClick={() => {
                  const z = fgRef.current?.zoom();
                  if (typeof z === 'number') fgRef.current?.zoom(z * 0.8, 250);
                }}
                aria-label="Zoom out"
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col lg:col-span-4">
          <CardHeader>
            <CardTitle>Entity & Provenance Inspector</CardTitle>
            <CardDescription>
              {selectedNode
                ? 'Source-linked relationships for the selected node'
                : 'Click any node in the graph to inspect evidence edges'}
            </CardDescription>
          </CardHeader>
          <CardContent className="max-h-[500px] flex-1 space-y-4 overflow-y-auto">
            {selectedNode ? (
              <>
                <div className="space-y-2 rounded-lg border border-white/10 bg-[#0b0c0f] p-4">
                  <div className="flex items-center justify-between">
                    <Badge variant="default">{selectedNode.type}</Badge>
                    <span className="font-mono text-[10px] text-zinc-500">
                      {connectedEdges.length} edges
                    </span>
                  </div>
                  <div className="text-base font-semibold text-white">{selectedNode.name}</div>
                </div>

                <div className="space-y-2.5">
                  {connectedEdges.map((edge) => (
                    <div
                      key={edge.id}
                      className="space-y-1.5 rounded-lg border border-white/[0.08] bg-[#16181d] p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-zinc-200">{edge.source_name}</span>
                        <Badge
                          variant={
                            edge.relation === 'CONTRADICTS'
                              ? 'destructive'
                              : edge.relation === 'SUPERSEDES'
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {edge.relation}
                        </Badge>
                        <span className="font-medium text-zinc-200">{edge.target_name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                        <FileText className="h-3 w-3 text-[#e07a38]" />
                        {edge.title}
                        {edge.section ? ` · ${edge.section}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-3 text-xs text-zinc-400">
                <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-4">
                  <div className="font-semibold text-zinc-200">Graph Stats</div>
                  <div className="flex justify-between">
                    <span>Visible Nodes</span>
                    <span className="font-mono text-white">{filteredData.nodes.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Visible Edges</span>
                    <span className="font-mono text-white">{filteredData.links.length}</span>
                  </div>
                </div>
                <p className="leading-relaxed">
                  Edges are extracted directly from indexed document chunks so authorization and
                  provenance always follow the source document.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
