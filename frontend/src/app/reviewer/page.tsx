'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ApiError, echoApi, SANDBOX_DATA } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { SolutionRecord } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { ElectricBorder, LatticeLoader } from '@/components/reactbits/SafeClientEffects';

export default function SolutionReviewerPage() {
  const { apiBaseUrl, token, demoMode } = useAuth();
  const queryClient = useQueryClient();

  const [projectName, setProjectName] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [originalFix, setOriginalFix] = useState('');
  const [verifiedFixText, setVerifiedFixText] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [localSolutions, setLocalSolutions] = useState<SolutionRecord[]>([]);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [actionError, setActionError] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const solutionsQuery = useQuery({
    queryKey: ['solutions', apiBaseUrl, token, demoMode],
    queryFn: async () => {
      if (demoMode && !token) return SANDBOX_DATA.solutions;
      if (!token) return [];
      return echoApi.listSolutions({ baseUrl: apiBaseUrl, token });
    },
    retry: false,
  });

  const isAdminDenied =
    solutionsQuery.error instanceof ApiError && solutionsQuery.error.status === 403;

  const solutions = useMemo(() => {
    const server = solutionsQuery.data ?? [];
    const seen = new Set(localSolutions.map((s) => s.id));
    return [...localSolutions, ...server.filter((s) => !seen.has(s.id))];
  }, [localSolutions, solutionsQuery.data]);

  const activeSolution = solutions.find((s) => s.id === selectedId) || solutions[0] || null;

  const scores = useMemo(() => {
    const ai = activeSolution?.ai_proposed_fix;
    const s = ai?.review?.scores || {
      correctness: ai?.correctness ?? 0,
      performance: ai?.performance ?? 0,
      maintainability: ai?.maintainability ?? 0,
      security: ai?.security ?? 0,
    };
    return [
      { metric: 'Correctness', score: Number(s.correctness) || 0, fullMark: 10 },
      { metric: 'Performance', score: Number(s.performance) || 0, fullMark: 10 },
      { metric: 'Maintainability', score: Number(s.maintainability) || 0, fullMark: 10 },
      { metric: 'Security', score: Number(s.security) || 0, fullMark: 10 },
    ];
  }, [activeSolution]);

  const handleSubmitSolution = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitStatus('working');
    setActionError('');
    try {
      let created: SolutionRecord;
      if (demoMode && !token) {
        await new Promise((r) => setTimeout(r, 600));
        created = {
          id: `sol-${Date.now()}`,
          project_name: projectName.trim(),
          problem_description: problemDescription.trim(),
          original_fix: originalFix.trim(),
          ai_proposed_fix: {
            mode: 'ai_proposed',
            suggested_fix:
              'Add bounded timeouts, structured error telemetry, and unit regression coverage before deploying.',
            rationale:
              'Original fix addresses immediate symptoms; adding explicit failure boundaries prevents cascade.',
            correctness: 8,
            performance: 7,
            maintainability: 8,
            security: 8,
            review: {
              original_assessment: 'Reasonable initial patch; needs explicit timeout bounds.',
              ai_proposed_improvement:
                'Wrap external calls with deterministic circuit breaker + regression tests.',
              potential_benefits: ['Prevents cascading worker exhaustion', 'Clear rollback safety'],
              potential_risks: ['Requires staging load verification'],
              feasibility_notes: 'Ready for engineering review.',
              scores: { correctness: 8, performance: 7, maintainability: 8, security: 8 },
              validation_status: 'Requires testing',
              related_historical_sources: [],
            },
          },
          verified_fix: null,
          status: 'pending',
          created_at: new Date().toISOString(),
        };
      } else {
        if (!token) {
          throw new Error('Connect a Bearer/Demo token or enable Sandbox Preview in the sidebar.');
        }
        created = await echoApi.createSolution(
          { baseUrl: apiBaseUrl, token },
          {
            project_name: projectName.trim(),
            problem_description: problemDescription.trim(),
            original_fix: originalFix.trim(),
          }
        );
        await queryClient.invalidateQueries({ queryKey: ['solutions'] });
      }
      setLocalSolutions((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setProjectName('');
      setProblemDescription('');
      setOriginalFix('');
      setShowCreateForm(false);
      setSubmitStatus('done');
    } catch (err) {
      setSubmitStatus('error');
      setActionError(err instanceof Error ? err.message : 'Submission failed');
    }
  };

  const handleVerify = async (status: 'approved' | 'rejected') => {
    if (!activeSolution) return;
    setSubmitStatus('working');
    setActionError('');
    try {
      const fixText =
        status === 'approved'
          ? verifiedFixText.trim() ||
            activeSolution.ai_proposed_fix?.suggested_fix ||
            activeSolution.original_fix
          : null;

      if (demoMode && !token) {
        setLocalSolutions((prev) =>
          prev.map((s) =>
            s.id === activeSolution.id ? { ...s, status, verified_fix: fixText } : s
          )
        );
      } else if (token) {
        const updated = await echoApi.verifySolution(
          { baseUrl: apiBaseUrl, token },
          activeSolution.id,
          { status, verified_fix: fixText }
        );
        setLocalSolutions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        await queryClient.invalidateQueries({ queryKey: ['solutions'] });
      }
      setVerifiedFixText('');
      setSubmitStatus('done');
    } catch (err) {
      setSubmitStatus('error');
      setActionError(err instanceof Error ? err.message : 'Verification failed');
    }
  };

  const handleReReview = async () => {
    if (!activeSolution || !token) return;
    setSubmitStatus('working');
    setActionError('');
    try {
      const updated = await echoApi.reReviewSolution(
        { baseUrl: apiBaseUrl, token },
        activeSolution.id
      );
      setLocalSolutions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      await queryClient.invalidateQueries({ queryKey: ['solutions'] });
      setSubmitStatus('done');
    } catch (err) {
      setSubmitStatus('error');
      setActionError(err instanceof Error ? err.message : 'Re-review failed');
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Badge variant="default">
            <ShieldCheck className="h-3 w-3" />
            Echo Improve
          </Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            3-Tier Solution Reviewer & Scorecard
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Original fixes stay immutable. AI proposals are evaluated across 4 metrics and require
            human verification before approval.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {submitStatus !== 'idle' && (
            <LatticeLoader
              status={submitStatus}
              pattern="spin"
              grid={4}
              label="Running Echo Improve"
              doneLabel="Updated in"
              errorLabel="Error in"
              color="#e07a38"
              doneColor="#34a875"
              errorColor="#dc4e42"
            />
          )}
          <Button onClick={() => setShowCreateForm(!showCreateForm)}>
            <Plus className="h-4 w-4" />
            {showCreateForm ? 'Close Form' : 'Submit Solution'}
          </Button>
        </div>
      </div>

      {isAdminDenied && (
        <div className="flex items-center gap-3 rounded-xl border border-[#d99b26]/35 bg-[#d99b26]/10 p-4 text-xs text-[#eab64d]">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            Reading the global solutions list and verifying fixes require an admin token (
            <code className="font-mono">echo_role=admin</code>). You can still submit a new solution
            above.
          </span>
        </div>
      )}

      {actionError && (
        <div className="rounded-lg border border-[#dc4e42]/35 bg-[#dc4e42]/10 p-3 text-xs text-[#f0837a]">
          {actionError}
        </div>
      )}

      {showCreateForm && (
        <Card className="border-[#e07a38]/35">
          <CardHeader>
            <CardTitle>Submit Employee Solution for Echo Improve Review</CardTitle>
            <CardDescription>
              Commits your original fix first, then invokes the AI review engine.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmitSolution} className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Project Name
                  </label>
                  <Input
                    required
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="e.g. Atlas Payments"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Problem Description
                  </label>
                  <Textarea
                    required
                    minLength={3}
                    rows={4}
                    value={problemDescription}
                    onChange={(e) => setProblemDescription(e.target.value)}
                    placeholder="Describe the incident or bottleneck..."
                  />
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Original Implemented Fix
                  </label>
                  <Textarea
                    required
                    minLength={3}
                    rows={6}
                    value={originalFix}
                    onChange={(e) => setOriginalFix(e.target.value)}
                    placeholder="Paste code diff, config change, or remediation steps..."
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" disabled={submitStatus === 'working'}>
                    <Sparkles className="h-4 w-4" />
                    Submit & Run AI Review
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Solutions Queue</CardTitle>
            <CardDescription>{solutions.length} tracked records</CardDescription>
          </CardHeader>
          <CardContent className="max-h-[680px] space-y-2.5 overflow-y-auto">
            {solutions.length === 0 ? (
              <div className="rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-6 text-center text-xs text-zinc-400">
                No solutions loaded. Submit a solution or enable Sandbox Preview.
              </div>
            ) : (
              solutions.map((sol) => {
                const selected = activeSolution?.id === sol.id;
                return (
                  <button
                    key={sol.id}
                    type="button"
                    onClick={() => setSelectedId(sol.id)}
                    className={`w-full rounded-lg border p-3.5 text-left transition cursor-pointer ${
                      selected
                        ? 'border-[#e07a38]/50 bg-[#e07a38]/10'
                        : 'border-white/[0.08] bg-[#0b0c0f] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{sol.project_name}</span>
                      <Badge
                        variant={
                          sol.status === 'approved'
                            ? 'success'
                            : sol.status === 'rejected'
                              ? 'destructive'
                              : 'warning'
                        }
                      >
                        {sol.status}
                      </Badge>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-zinc-400">
                      {sol.problem_description}
                    </p>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-8">
          {activeSolution ? (
            <>
              <Card>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>4-Metric Solution Review Scorecard</CardTitle>
                    <CardDescription>
                      Evaluating Original Fix across Correctness, Performance, Maintainability, and
                      Security (1–10)
                    </CardDescription>
                  </div>
                  {activeSolution.status === 'pending' && token && (
                    <Button size="sm" variant="outline" onClick={handleReReview}>
                      <RefreshCw className="h-3.5 w-3.5" />
                      Re-run AI Review
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="grid gap-6 md:grid-cols-2">
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart cx="50%" cy="50%" outerRadius="72%" data={scores}>
                        <PolarGrid stroke="rgba(255,255,255,0.1)" />
                        <PolarAngleAxis dataKey="metric" stroke="#d4d4d8" fontSize={11} />
                        <PolarRadiusAxis domain={[0, 10]} tick={false} axisLine={false} />
                        <Radar
                          name="Original Fix"
                          dataKey="score"
                          stroke="#e07a38"
                          fill="#e07a38"
                          fillOpacity={0.28}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#111317',
                            border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={scores} layout="vertical" margin={{ left: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis type="number" domain={[0, 10]} stroke="#71717a" fontSize={11} />
                        <YAxis
                          dataKey="metric"
                          type="category"
                          stroke="#d4d4d8"
                          fontSize={11}
                          width={95}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#111317',
                            border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                        />
                        <Bar dataKey="score" fill="#6c8ebf" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <Badge variant="secondary" className="w-fit">
                      Tier 1 · Original Fix (Immutable)
                    </Badge>
                    <CardTitle className="pt-1">{activeSolution.project_name}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div>
                      <div className="font-semibold text-zinc-400">Problem</div>
                      <p className="mt-1 leading-relaxed text-zinc-200">
                        {activeSolution.problem_description}
                      </p>
                    </div>
                    <div className="rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-3">
                      <div className="font-semibold text-zinc-400">Implemented Fix</div>
                      <p className="mt-1 leading-relaxed text-zinc-100">
                        {activeSolution.original_fix}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <ElectricBorder color="#e07a38" glowColor="#d99b26" borderRadius={12} glow={0.3}>
                  <div className="h-full space-y-3 rounded-xl bg-[#111317] p-5 text-xs">
                    <div className="flex items-center justify-between">
                      <Badge variant="default">Tier 2 · AI-Proposed Improvement</Badge>
                      <span className="font-mono text-[10px] text-[#eab64d]">
                        {activeSolution.ai_proposed_fix?.review?.validation_status ??
                          'Candidate Only'}
                      </span>
                    </div>
                    {activeSolution.ai_proposed_fix ? (
                      <>
                        <p className="leading-relaxed text-zinc-100">
                          {activeSolution.ai_proposed_fix.suggested_fix}
                        </p>
                        {activeSolution.ai_proposed_fix.rationale && (
                          <div className="rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-3 text-zinc-300">
                            <span className="font-semibold text-[#f09b63]">Assessment: </span>
                            {activeSolution.ai_proposed_fix.rationale}
                          </div>
                        )}
                        {activeSolution.ai_proposed_fix.review?.potential_benefits && (
                          <div>
                            <div className="font-semibold text-[#5fd19d]">Potential Benefits</div>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-zinc-300">
                              {activeSolution.ai_proposed_fix.review.potential_benefits.map((b) => (
                                <li key={b}>{b}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-zinc-400">No AI proposal generated yet.</p>
                    )}
                  </div>
                </ElectricBorder>
              </div>

              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Badge
                      variant={
                        activeSolution.status === 'approved'
                          ? 'success'
                          : activeSolution.status === 'rejected'
                            ? 'destructive'
                            : 'warning'
                      }
                    >
                      Tier 3 · Human Verification ({activeSolution.status.toUpperCase()})
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {activeSolution.status === 'pending' ? (
                    <>
                      <Textarea
                        rows={3}
                        value={verifiedFixText}
                        onChange={(e) => setVerifiedFixText(e.target.value)}
                        placeholder="Enter final human-verified production fix (or leave blank to adopt AI-proposed fix on approve)..."
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleVerify('rejected')}
                        >
                          <XCircle className="h-4 w-4" />
                          Reject
                        </Button>
                        <Button
                          variant="success"
                          size="sm"
                          onClick={() => handleVerify('approved')}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Approve Verified Fix
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-4 text-xs text-zinc-200">
                      {activeSolution.verified_fix || 'Solution was marked rejected by reviewer.'}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          ) : (
            <Card className="flex min-h-[420px] items-center justify-center">
              <CardContent className="text-center text-sm text-zinc-400">
                Select a solution from the queue or submit a new one.
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
