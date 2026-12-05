'use client';

import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Cpu, Database, RefreshCw, Server, ShieldAlert } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { echoApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  CrystalizedBall,
  ElectricBorder,
  LatticeLoader,
} from '@/components/reactbits/SafeClientEffects';

interface LatencySample {
  time: string;
  ms: number;
  status: string;
}

export default function ResilienceMonitorPage() {
  const { apiBaseUrl } = useAuth();
  const [pollInterval, setPollInterval] = useState<number>(5000);
  const [samples, setSamples] = useState<LatencySample[]>([]);

  const healthQuery = useQuery({
    queryKey: ['resilience-health', apiBaseUrl],
    queryFn: () => echoApi.health({ baseUrl: apiBaseUrl }),
    refetchInterval: pollInterval > 0 ? pollInterval : false,
    retry: false,
  });

  useEffect(() => {
    if (!healthQuery.dataUpdatedAt) return;
    const label = new Date(healthQuery.dataUpdatedAt).toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const ms = healthQuery.data?.database_ms ?? 0;
    const status = healthQuery.isError ? 'offline' : healthQuery.data?.status ?? 'unknown';

    setSamples((prev) => [...prev.slice(-19), { time: label, ms, status }]);
  }, [healthQuery.data, healthQuery.dataUpdatedAt, healthQuery.isError]);

  const isHealthy = healthQuery.data?.status === 'healthy';
  const isOffline = healthQuery.isError;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Badge variant={isHealthy ? 'success' : isOffline ? 'destructive' : 'warning'}>
            <Activity className="h-3 w-3" />
            TanStack Query Live Poller
          </Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Echo Infrastructure Monitor
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Real-time health telemetry for FastAPI, PostgreSQL/pgvector, and Gemini → Groq
            failover pipelines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[5000, 15000, 0].map((ms) => (
            <Button
              key={ms}
              size="sm"
              variant={pollInterval === ms ? 'default' : 'outline'}
              onClick={() => setPollInterval(ms)}
            >
              {ms === 0 ? 'Paused' : `${ms / 1000}s Poll`}
            </Button>
          ))}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => healthQuery.refetch()}
            disabled={healthQuery.isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${healthQuery.isFetching ? 'animate-spin' : ''}`} />
            Ping Now
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <ElectricBorder
            color={isHealthy ? '#34a875' : isOffline ? '#dc4e42' : '#d99b26'}
            borderRadius={14}
            glow={0.3}
          >
            <div className="space-y-5 rounded-xl bg-[#111317] p-6">
              <div className="flex items-center justify-between">
                <LatticeLoader
                  status={
                    healthQuery.isFetching ? 'working' : isOffline ? 'error' : 'done'
                  }
                  pattern="pulse"
                  grid={4}
                  label="Polling /health"
                  doneLabel={isHealthy ? 'Heartbeat OK' : 'API Reachable (Degraded)'}
                  errorLabel="Unreachable"
                  color={isHealthy ? '#34a875' : isOffline ? '#dc4e42' : '#d99b26'}
                  doneColor={isHealthy ? '#34a875' : '#d99b26'}
                  errorColor="#dc4e42"
                />
                <Badge variant={isHealthy ? 'success' : isOffline ? 'destructive' : 'warning'}>
                  {isOffline ? 'OFFLINE' : (healthQuery.data?.status ?? 'CHECKING').toUpperCase()}
                </Badge>
              </div>

              <div className="mx-auto h-52 w-52">
                <CrystalizedBall
                  preset="ember"
                  color={isHealthy ? '#34a875' : '#dc4e42'}
                  size={0.76}
                  crackle={isHealthy ? 0.45 : 0.85}
                  glow={0.75}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-3">
                  <div className="text-zinc-400">Database</div>
                  <div className="mt-1 font-semibold text-white">
                    {healthQuery.data?.database ?? (isOffline ? 'unreachable' : 'checking...')}
                  </div>
                </div>
                <div className="rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-3">
                  <div className="text-zinc-400">Ping Latency</div>
                  <div className="mt-1 font-mono font-semibold text-[#5fd19d]">
                    {healthQuery.data?.database_ms !== undefined
                      ? `${healthQuery.data.database_ms} ms`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          </ElectricBorder>
        </div>

        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle>Live Database Ping Latency (ms)</CardTitle>
              <CardDescription>
                Rolling 20-sample heartbeat stream from {apiBaseUrl}/health
              </CardDescription>
            </CardHeader>
            <CardContent className="h-60 w-full">
              {isOffline && samples.every((s) => s.ms === 0) ? (
                <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-white/10 bg-[#0b0c0f] p-6 text-center text-xs text-zinc-400">
                  <p className="font-medium text-zinc-200">
                    Cannot reach FastAPI backend at {apiBaseUrl}/health
                  </p>
                  <p className="mt-1 max-w-md text-zinc-500">
                    Start Uvicorn on port 8000 and open the frontend via http://localhost:3000 so
                    CORS allows health polling.
                  </p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={samples}>
                    <defs>
                      <linearGradient id="latGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#34a875" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#34a875" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="time" stroke="#71717a" fontSize={11} />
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
                      dataKey="ms"
                      stroke="#34a875"
                      fill="url(#latGrad)"
                      name="Latency (ms)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="space-y-2 p-4">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <Cpu className="h-4 w-4 text-[#e07a38]" />
                  AI Mode
                </div>
                <div className="text-lg font-bold uppercase text-white">
                  {healthQuery.data?.ai?.mode ?? '—'}
                </div>
                <div className="text-[11px] text-zinc-400">
                  Generation: {healthQuery.data?.ai?.generation ?? '—'}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2 p-4">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <ShieldAlert className="h-4 w-4 text-[#6c8ebf]" />
                  Resilience Fallback
                </div>
                <div className="font-mono text-sm font-bold text-white">
                  {healthQuery.data?.ai?.fallback ?? 'extractive_answer'}
                </div>
                <div className="text-[11px] text-zinc-400">
                  Gemini primary → Groq fallback → Extractive
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2 p-4">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <Server className="h-4 w-4 text-[#34a875]" />
                  Vector Store
                </div>
                <div className="flex items-center gap-2 text-lg font-bold text-white">
                  <Database className="h-4 w-4 text-[#34a875]" />
                  pgvector
                </div>
                <div className="text-[11px] text-zinc-400">768-dim cosine + BM25</div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
