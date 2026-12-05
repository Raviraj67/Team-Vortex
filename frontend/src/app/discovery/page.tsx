'use client';

import React, { useState } from 'react';
import { CheckCircle2, FileText, Radar, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react';
import { echoApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { RadarAlert } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { ElectricBorder, LatticeLoader } from '@/components/reactbits/SafeClientEffects';

const SAMPLE_SCENARIOS = [
  {
    label: 'Retry Loop Migration',
    project: 'Billing Service v2',
    context:
      'We are adding a synchronous 2-second retry wrapper on payment worker timeouts and raising PostgreSQL max_connections to 300 to avoid dropped transactions.',
  },
  {
    label: 'Redis Pool Saturation',
    project: 'Edge Auth',
    context:
      'Seeing intermittent Redis connection pool exhaustion during token rotation bursts. Considering disabling keepalive idle timeouts.',
  },
];

export default function DiscoveryRadarPage() {
  const { apiBaseUrl, token, demoMode } = useAuth();
  const [projectName, setProjectName] = useState('Billing Service v2');
  const [context, setContext] = useState(SAMPLE_SCENARIOS[0].context);
  const [scanStatus, setScanStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [alert, setAlert] = useState<RadarAlert | null>(null);
  const [noMatch, setNoMatch] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState<'helpful' | 'dismissed' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const runRadarCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanStatus('working');
    setErrorMsg('');
    setNoMatch(false);
    setFeedbackSent(null);

    try {
      let found: RadarAlert | null = null;
      if (demoMode && !token) {
        await new Promise((r) => setTimeout(r, 600));
        found = {
          alert_key: '33333333-3333-3333-3333-333333333301',
          project_name: 'Atlas Payments',
          source: {
            document_id: '11111111-1111-1111-1111-111111111101',
            chunk_id: '33333333-3333-3333-3333-333333333301',
            title: 'postmortem-checkout-timeout-2025.md',
            section: 'Remediation',
            source_date: '2026-11-18',
          },
          excerpt:
            'Fixed 2s retry loops amplified thundering-herd retries across 48 checkout workers and exhausted DB connections even after raising max_connections. Switching to full-jitter exponential backoff + PgBouncer resolved the outage.',
          reason:
            'Your proposed 2-second retry wrapper + max_connections increase closely matches a prior Atlas Payments outage caused by retry storms.',
          similarity: 0.914,
          recommended_action:
            'Replace fixed 2s retries with full-jitter exponential backoff and enforce idempotency keys before scaling DB connections.',
          provider_used: 'gemini (gemini-3.5-flash-lite)',
        };
      } else {
        if (!token) {
          throw new Error('Connect a Bearer/Demo token or enable Sandbox Preview in the sidebar.');
        }
        const res = await echoApi.discoveryCheck(
          { baseUrl: apiBaseUrl, token },
          projectName,
          context
        );
        found = res.alert;
      }

      setAlert(found);
      setNoMatch(!found);
      setScanStatus('done');
    } catch (err) {
      setScanStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Discovery check failed');
    }
  };

  const sendFeedback = async (isHelpful: boolean) => {
    if (!alert) return;
    try {
      if (!(demoMode && !token) && token) {
        await echoApi.discoveryFeedback({ baseUrl: apiBaseUrl, token }, alert.alert_key, isHelpful);
      }
      setFeedbackSent(isHelpful ? 'helpful' : 'dismissed');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save feedback');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Badge variant="default">
            <Radar className="h-3 w-3" />
            Proactive Echo Radar
          </Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Forgotten Knowledge Discovery
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Scan current engineering work against past projects to surface hidden lessons before
            incidents repeat.
          </p>
        </div>

        {scanStatus !== 'idle' && (
          <div className="rounded-lg border border-white/10 bg-[#111317] px-4 py-2">
            <LatticeLoader
              status={scanStatus}
              pattern="ripple"
              grid={3}
              label="Scanning cross-project memory"
              doneLabel="Radar complete in"
              errorLabel="Scan failed in"
              color="#e07a38"
              doneColor="#34a875"
              errorColor="#dc4e42"
            />
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Active Context Scanner</CardTitle>
            <CardDescription>
              Describe the architecture change, bug, or design you are working on.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {SAMPLE_SCENARIOS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setProjectName(s.project);
                    setContext(s.context);
                  }}
                  className="rounded-md border border-white/10 bg-[#181a20] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-[#e07a38]/40 hover:text-[#f09b63] transition cursor-pointer"
                >
                  Preset: {s.label}
                </button>
              ))}
            </div>

            <form onSubmit={runRadarCheck} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Current Project Name
                </label>
                <Input
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  required
                  placeholder="e.g. Phoenix Checkout"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Working Context / Design Note (min 10 chars)
                </label>
                <Textarea
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                  required
                  minLength={10}
                  rows={6}
                  placeholder="Paste PR summary, error symptoms, or proposed implementation..."
                />
              </div>
              <Button type="submit" className="w-full" disabled={scanStatus === 'working'}>
                <Radar className="h-4 w-4" />
                {scanStatus === 'working' ? 'Scanning Memory...' : 'Run Echo Radar Check'}
              </Button>
            </form>

            {errorMsg && (
              <div className="rounded-lg border border-[#dc4e42]/35 bg-[#dc4e42]/10 p-3 text-xs text-[#f0837a]">
                {errorMsg}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="lg:col-span-7">
          {alert ? (
            <ElectricBorder color="#e07a38" glowColor="#d99b26" borderRadius={14} glow={0.35}>
              <div className="space-y-5 rounded-xl bg-[#111317] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="warning">
                      <Sparkles className="h-3 w-3" />
                      Cross-Project Match Found
                    </Badge>
                    <Badge variant="default" className="font-mono">
                      {(alert.similarity * 100).toFixed(1)}% Similarity
                    </Badge>
                  </div>
                  <span className="font-mono text-xs text-zinc-400">
                    Origin: {alert.project_name}
                  </span>
                </div>

                <div className="space-y-2">
                  <h3 className="text-lg font-semibold text-white">Why This Matters Right Now</h3>
                  <p className="text-sm leading-relaxed text-zinc-200">{alert.reason}</p>
                </div>

                {alert.recommended_action && (
                  <div className="rounded-lg border border-[#e07a38]/30 bg-[#e07a38]/10 p-4">
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#f09b63]">
                      Recommended Action
                    </div>
                    <p className="mt-1 text-sm text-zinc-100">{alert.recommended_action}</p>
                  </div>
                )}

                <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-4">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span className="flex items-center gap-1.5 font-medium text-zinc-200">
                      <FileText className="h-3.5 w-3.5 text-[#e07a38]" />
                      {alert.source.title}
                      {alert.source.section ? ` · ${alert.source.section}` : ''}
                    </span>
                    <span>{alert.source.source_date}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-300">{alert.excerpt}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3">
                  <span className="text-xs text-zinc-400">
                    Was this alert helpful? Dismissing suppresses future repeats.
                  </span>
                  {feedbackSent ? (
                    <Badge variant={feedbackSent === 'helpful' ? 'success' : 'secondary'}>
                      <CheckCircle2 className="h-3 w-3" />
                      {feedbackSent === 'helpful'
                        ? 'Marked Helpful'
                        : 'Dismissed for your account'}
                    </Badge>
                  ) : (
                    <div className="flex gap-2">
                      <Button size="sm" variant="success" onClick={() => sendFeedback(true)}>
                        <ThumbsUp className="h-3.5 w-3.5" />
                        Helpful
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => sendFeedback(false)}>
                        <ThumbsDown className="h-3.5 w-3.5" />
                        Dismiss
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </ElectricBorder>
          ) : (
            <Card className="flex h-full min-h-[380px] items-center justify-center">
              <CardContent className="max-w-md space-y-3 py-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-[#181a20] text-[#e07a38]">
                  <Radar className="h-6 w-6" />
                </div>
                <h3 className="text-base font-semibold text-white">
                  {noMatch ? 'No High-Risk Historical Overlap' : 'Ready to Scan'}
                </h3>
                <p className="text-xs leading-relaxed text-zinc-400">
                  {noMatch
                    ? 'Echo Radar found no cross-project postmortems or decisions above the relevance threshold for this context.'
                    : 'Submit your project context on the left to check whether another team already solved—or hit a snag with—a similar problem.'}
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
