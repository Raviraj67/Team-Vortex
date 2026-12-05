'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  Database,
  FileText,
  FolderKanban,
  Layers,
  MessageSquareText,
  Network,
  Radar,
  ShieldCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { echoApi, SANDBOX_DATA } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  CrystalizedBall,
  EchoText,
  ElectricBorder,
  FallingText,
  GhostFibers,
  ScrollExpand,
} from '@/components/reactbits/SafeClientEffects';

const VELOCITY_SERIES = [
  { day: 'Mon', queries: 18, grounded: 17 },
  { day: 'Tue', queries: 29, grounded: 27 },
  { day: 'Wed', queries: 34, grounded: 33 },
  { day: 'Thu', queries: 42, grounded: 40 },
  { day: 'Fri', queries: 51, grounded: 49 },
  { day: 'Sat', queries: 24, grounded: 23 },
  { day: 'Sun', queries: 38, grounded: 37 },
];

export default function CommandOverviewPage() {
  const { apiBaseUrl, token, demoMode, setDemoMode } = useAuth();

  const healthQuery = useQuery({
    queryKey: ['health', apiBaseUrl],
    queryFn: () => echoApi.health({ baseUrl: apiBaseUrl }),
    refetchInterval: 15_000,
    retry: false,
  });

  const analyticsQuery = useQuery({
    queryKey: ['analytics', apiBaseUrl, token, demoMode],
    queryFn: async () => {
      if (demoMode) return SANDBOX_DATA.analytics;
      if (!token) return null;
      return echoApi.analytics({ baseUrl: apiBaseUrl, token });
    },
    retry: false,
  });

  const graphQuery = useQuery({
    queryKey: ['graph', apiBaseUrl, token, demoMode],
    queryFn: async () => {
      if (demoMode) return SANDBOX_DATA.graph;
      if (!token) return null;
      return echoApi.graph({ baseUrl: apiBaseUrl, token });
    },
    retry: false,
  });

  const analytics = analyticsQuery.data ?? (demoMode ? SANDBOX_DATA.analytics : null);
  const graphData = graphQuery.data ?? (demoMode ? SANDBOX_DATA.graph : null);

  const entityBreakdown = useMemo(() => {
    const counts: Record<string, number> = {
      Project: 0,
      Decision: 0,
      Issue: 0,
      Person: 0,
      Date: 0,
    };
    if (graphData) {
      for (const n of graphData.nodes) {
        counts[n.type] = (counts[n.type] || 0) + 1;
      }
    }
    return Object.entries(counts).map(([type, count]) => ({ type, count }));
  }, [graphData]);

  const conflictCount = useMemo(() => {
    if (!graphData) return 0;
    return graphData.links.filter(
      (l) => l.relation === 'CONTRADICTS' || l.relation === 'SUPERSEDES'
    ).length;
  }, [graphData]);

  const isHealthy = healthQuery.data?.status === 'healthy';

  return (
    <div className="space-y-8 pb-16">
      {/* Hero Banner — Warm Carbon & Copper Editorial Grading */}
      <section className="relative overflow-hidden border-b border-white/[0.08] bg-[#090a0c]">
        <div className="pointer-events-none absolute inset-0 opacity-55">
          <GhostFibers
            glowColor="#e07a38"
            lineColor="#e4e4e7"
            secondaryColor="#52525b"
            speed={0.35}
            glow={0.6}
            vignette={0.55}
            hoverEffect="focus"
          />
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-[#090a0c]/55 to-[#090a0c]" />

        <div className="relative z-10 mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={isHealthy ? 'success' : 'default'}>
                  {isHealthy
                    ? `Echo Core Online · ${healthQuery.data?.ai?.mode?.toUpperCase() ?? 'CLOUD'}`
                    : 'Organizational Intelligence Platform'}
                </Badge>
                {!token && !demoMode && (
                  <button
                    type="button"
                    onClick={() => setDemoMode(true)}
                    className="rounded-md border border-[#d99b26]/35 bg-[#d99b26]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#eab64d] hover:bg-[#d99b26]/20 transition cursor-pointer"
                  >
                    Enable Sandbox Preview Data →
                  </button>
                )}
              </div>

              <div>
                <EchoText
                  text="Project Echo"
                  echoes={8}
                  offset={24}
                  echoStyle="outline"
                  echoColors={['#e07a38', '#52525b']}
                  fontSize="clamp(2.4rem, 5.5vw, 4.25rem)"
                  fontWeight={800}
                  color="#f4f4f5"
                />
                <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
                  Institutional memory engineered for precision. Grounded RAG retrieval with
                  verifiable citations, proactive cross-project Echo Radar, decision provenance
                  graphs, and 3-tier solution reviews.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <Link href="/ask">
                  <Button size="lg" variant="default">
                    <MessageSquareText className="h-4 w-4" />
                    Ask Echo
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/graph">
                  <Button size="lg" variant="secondary">
                    <Network className="h-4 w-4" />
                    Knowledge Graph
                  </Button>
                </Link>
                <Link href="/discovery">
                  <Button size="lg" variant="outline">
                    <Radar className="h-4 w-4" />
                    Echo Radar
                  </Button>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative mx-auto h-64 w-64 sm:h-72 sm:w-72">
                <CrystalizedBall
                  preset="ember"
                  color={isHealthy ? '#e07a38' : '#71717a'}
                  size={0.76}
                  crackle={0.65}
                  glow={0.75}
                  interactive
                />
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end pb-3 text-center">
                  <span className="rounded-md border border-white/10 bg-[#111317]/90 px-3 py-1 font-mono text-[11px] text-zinc-300">
                    {isHealthy
                      ? `DB ${healthQuery.data?.database_ms ?? 0}ms · ${healthQuery.data?.ai?.generation ?? 'ready'}`
                      : demoMode
                        ? 'Sandbox Telemetry Core'
                        : 'Awaiting Backend Session'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6 lg:px-8">
        {/* KPI Row */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-zinc-400">Indexed Documents</p>
                <p className="mt-1 font-mono text-3xl font-semibold tracking-tight text-white">
                  {analytics ? analytics.documents : '—'}
                </p>
                <p className="mt-1 text-[11px] text-[#f09b63]">Department-scoped memory</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#181a20] text-[#e07a38]">
                <FileText className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-zinc-400">Active Projects</p>
                <p className="mt-1 font-mono text-3xl font-semibold tracking-tight text-white">
                  {analytics ? analytics.projects : '—'}
                </p>
                <p className="mt-1 text-[11px] text-[#9ab7e0]">Cross-project radar enabled</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#181a20] text-[#6c8ebf]">
                <FolderKanban className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-zinc-400">Vector Chunks</p>
                <p className="mt-1 font-mono text-3xl font-semibold tracking-tight text-white">
                  {analytics ? analytics.chunks : '—'}
                </p>
                <p className="mt-1 text-[11px] text-[#5fd19d]">Hybrid pgvector + BM25</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#181a20] text-[#34a875]">
                <Layers className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-zinc-400">Decision Links</p>
                <p className="mt-1 font-mono text-3xl font-semibold tracking-tight text-white">
                  {graphData ? `${graphData.links.length}` : '—'}
                </p>
                <p className="mt-1 text-[11px] text-[#eab64d]">
                  {graphData ? `${conflictCount} conflict / supersession edges` : 'Connect to view'}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#181a20] text-[#d99b26]">
                <Network className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </section>

        {/* ElectricBorder Featured Action Card + Recharts Analytics */}
        <section className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <ElectricBorder
              color="#e07a38"
              glowColor="#d99b26"
              borderRadius={14}
              intensity={0.55}
              glow={0.35}
            >
              <div className="rounded-xl bg-[#111317] p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <Badge variant="default">Echo Radar & Review</Badge>
                  <span className="font-mono text-[10px] tracking-wider text-zinc-400">
                    WORKSPACE
                  </span>
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    Prevent Repeated Incidents Across Teams
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    Evaluate proposed changes against historical postmortems, trace superseding
                    architecture decisions, and score engineering fixes across 4 reliability
                    dimensions.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href="/repository"
                    className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#181a20] p-3 text-xs font-medium text-zinc-200 hover:border-[#e07a38]/40 transition"
                  >
                    <Database className="h-4 w-4 text-[#e07a38]" />
                    Ingest Docs
                  </Link>
                  <Link
                    href="/reviewer"
                    className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#181a20] p-3 text-xs font-medium text-zinc-200 hover:border-[#6c8ebf]/40 transition"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#6c8ebf]" />
                    Echo Improve
                  </Link>
                  <Link
                    href="/discovery"
                    className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#181a20] p-3 text-xs font-medium text-zinc-200 hover:border-[#d99b26]/40 transition"
                  >
                    <Radar className="h-4 w-4 text-[#d99b26]" />
                    Run Radar
                  </Link>
                  <Link
                    href="/resilience"
                    className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#181a20] p-3 text-xs font-medium text-zinc-200 hover:border-[#34a875]/40 transition"
                  >
                    <Activity className="h-4 w-4 text-[#34a875]" />
                    Infra Monitor
                  </Link>
                </div>
              </div>
            </ElectricBorder>
          </div>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Knowledge Retrieval & Graph Distribution</CardTitle>
              <CardDescription>
                Weekly query throughput vs. citation-grounded answers and graph entity breakdown
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6 md:grid-cols-2">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={VELOCITY_SERIES}>
                    <defs>
                      <linearGradient id="gradQueries" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#e07a38" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#e07a38" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="day" stroke="#71717a" fontSize={11} />
                    <YAxis stroke="#71717a" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111317',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="queries"
                      stroke="#e07a38"
                      fillOpacity={1}
                      fill="url(#gradQueries)"
                      name="Queries"
                    />
                    <Area
                      type="monotone"
                      dataKey="grounded"
                      stroke="#34a875"
                      fillOpacity={0.12}
                      fill="#34a875"
                      name="Cited"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={entityBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="type" stroke="#71717a" fontSize={11} />
                    <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111317',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" fill="#6c8ebf" radius={[4, 4, 0, 0]} name="Graph Nodes" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* ScrollExpand + FallingText */}
        <section className="grid gap-6 lg:grid-cols-12">
          <Card className="overflow-hidden lg:col-span-7">
            <CardHeader>
              <CardTitle>Interactive System Architecture</CardTitle>
              <CardDescription>
                Scroll inside the viewport to expand the Project Echo knowledge mesh
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="h-[360px] w-full border-t border-white/[0.08]">
                <ScrollExpand
                  src="/echo-architecture.svg"
                  alt="Project Echo Knowledge Mesh Architecture"
                  title="Echo Mesh"
                  scrollHint="Scroll inside to reveal pipeline layers"
                  startWidth={54}
                  startHeight={66}
                  startRadius={16}
                  scrollDistance={0.85}
                  holdDistance={0.2}
                >
                  <div className="max-w-lg space-y-3 rounded-xl border border-white/15 bg-[#111317]/95 p-6">
                    <Badge variant="default">5-Engine Pipeline</Badge>
                    <h3 className="text-lg font-semibold text-white">
                      Memory → Graph → Retrieval → Radar → Improve
                    </h3>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      Every markdown or incident document is chunked, embedded with pgvector, linked
                      into provenanced decision edges, indexed for Echo Radar alerts, and protected
                      by Gemini + Groq failover.
                    </p>
                  </div>
                </ScrollExpand>
              </div>
            </CardContent>
          </Card>

          <Card className="flex flex-col lg:col-span-5">
            <CardHeader>
              <CardTitle>Core Intelligence Capabilities</CardTitle>
              <CardDescription>
                Hover or drag the physics-enabled tags below (Matter.js)
              </CardDescription>
            </CardHeader>
            <CardContent className="min-h-[300px] flex-1">
              <div className="h-[300px] w-full rounded-lg border border-white/[0.08] bg-[#0b0c0f]">
                <FallingText
                  text="Pgvector Citations EchoRadar KnowledgeGraph Failover 3TierReview Provenance DecisionLinks HybridSearch"
                  highlightWords={['EchoRadar', 'KnowledgeGraph', '3TierReview', 'Failover']}
                  trigger="hover"
                  variant="tiles"
                  gravity={0.85}
                  bounciness={0.35}
                  restoreDelay={3500}
                  accentColor="#e07a38"
                  theme="dark"
                  fontSize="0.86rem"
                />
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
