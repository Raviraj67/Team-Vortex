'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  FileText,
  GitCompare,
  MessageSquareText,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { echoApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { ChunkDetail, CitationSource, QueryResponse, QueryTurn } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ElectricBorder, LatticeLoader } from '@/components/reactbits/SafeClientEffects';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  response?: QueryResponse;
}

const SUGGESTED_QUESTIONS = [
  'Why did checkout timeouts happen and what decision superseded the fixed retry loop?',
  'How does Project Echo combine vector search and lexical ranking?',
  'Which services experienced Redis connection pool exhaustion?',
];

export default function AskEchoPage() {
  const { apiBaseUrl, token, demoMode } = useAuth();
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedCitation, setSelectedCitation] = useState<CitationSource | null>(null);
  const [chunkDetail, setChunkDetail] = useState<ChunkDetail | null>(null);
  const [chunkLoading, setChunkLoading] = useState(false);

  const askQuestion = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (trimmed.length < 3) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const nextHistory: QueryTurn[] = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content.slice(0, 1900),
    }));

    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setStatus('working');
    setErrorMsg('');

    try {
      let resp: QueryResponse;
      if (demoMode && !token) {
        await new Promise((r) => setTimeout(r, 550));
        resp = {
          answer:
            'Checkout timeouts were triggered by a synchronized fixed 2-second retry loop exhausting the database connection pool. Jittered exponential backoff with a circuit breaker superseded the fixed retry loop.',
          mode: 'sandbox_preview',
          claims: [
            {
              text: 'Checkout retry storms saturated upstream DB pools under fixed 2s retry intervals.',
              citations: [
                {
                  document_id: '11111111-1111-1111-1111-111111111101',
                  chunk_id: 'c-101',
                  title: 'postmortem-checkout-timeout-2025.md',
                  section: 'Remediation',
                  source_date: '2026-11-18',
                },
              ],
            },
            {
              text: 'Architectural ADR replaced fixed retries with full-jitter exponential backoff and PgBouncer transaction pooling.',
              citations: [
                {
                  document_id: '11111111-1111-1111-1111-111111111101',
                  chunk_id: 'c-102',
                  title: 'postmortem-checkout-timeout-2025.md',
                  section: 'Architecture Decision',
                  source_date: '2026-11-18',
                },
              ],
            },
          ],
          decision_links: [
            {
              id: 'e2',
              source: 'n-dec-backoff',
              target: 'n-dec-sync',
              source_name: 'Jittered Exponential Backoff',
              target_name: 'Fixed 2s Retry Loop',
              source_type: 'Decision',
              target_type: 'Decision',
              relation: 'SUPERSEDES',
              document_id: '11111111-1111-1111-1111-111111111101',
              chunk_id: 'c-102',
              title: 'postmortem-checkout-timeout-2025.md',
              section: 'Architecture Decision',
            },
          ],
        };
      } else {
        if (!token) {
          throw new Error('Connect a Bearer/Demo token or enable Sandbox Preview in the sidebar.');
        }
        resp = await echoApi.query({ baseUrl: apiBaseUrl, token }, trimmed, nextHistory);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: resp.answer,
          response: resp,
        },
      ]);
      setStatus('done');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Query failed');
    }
  };

  const inspectCitation = async (citation: CitationSource) => {
    setSelectedCitation(citation);
    setChunkLoading(true);
    setChunkDetail(null);
    try {
      if (demoMode && !token) {
        setChunkDetail({
          title: citation.title,
          project_name: 'Atlas Payments',
          section: citation.section,
          content:
            'During peak traffic, the legacy fixed 2s retry loop created synchronized thundering-herd retries across 48 checkout workers. Remediation: replaced with full-jitter exponential backoff + PgBouncer bounded pool.',
        });
      } else if (token) {
        const detail = await echoApi.chunkDetail(
          { baseUrl: apiBaseUrl, token },
          citation.document_id,
          citation.chunk_id
        );
        setChunkDetail(detail);
      }
    } catch {
      setChunkDetail({
        title: citation.title,
        project_name: 'Unknown',
        section: citation.section,
        content: 'Unable to load source chunk content from the server.',
      });
    } finally {
      setChunkLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="default">
              <MessageSquareText className="h-3 w-3" />
              Grounded RAG
            </Badge>
            <Badge variant="secondary">Citation-Verified</Badge>
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Ask Echo
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Query institutional memory with strict excerpt grounding, provenance links, and
            decision conflict detection.
          </p>
        </div>

        {status !== 'idle' && (
          <div className="rounded-lg border border-white/10 bg-[#111317] px-4 py-2">
            <LatticeLoader
              status={status}
              pattern="orbit"
              grid={3}
              label="Retrieving memory"
              doneLabel="Grounded in"
              errorLabel="Failed after"
              color="#e07a38"
              doneColor="#34a875"
              errorColor="#dc4e42"
            />
          </div>
        )}
      </div>

      {messages.length === 0 && (
        <div className="grid gap-3 md:grid-cols-3">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => askQuestion(q)}
              className="rounded-xl border border-white/[0.08] bg-[#111317] p-4 text-left text-xs leading-relaxed text-zinc-300 transition hover:border-[#e07a38]/40 hover:bg-[#161920] cursor-pointer"
            >
              <Sparkles className="mb-2 h-4 w-4 text-[#e07a38]" />
              {q}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {messages.map((msg) => (
          <Card
            key={msg.id}
            className={
              msg.role === 'user'
                ? 'ml-auto max-w-3xl border-[#e07a38]/30 bg-[#181512]'
                : 'border-white/[0.08] bg-[#111317]'
            }
          >
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  {msg.role === 'user' ? 'Engineer' : 'Project Echo'}
                </span>
                {msg.response && (
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    {msg.response.mode}
                  </Badge>
                )}
              </div>

              {msg.role === 'user' ? (
                <p className="text-sm text-zinc-100">{msg.content}</p>
              ) : (
                <div className="space-y-4">
                  {msg.response?.claims && msg.response.claims.length > 0 ? (
                    <div className="space-y-3">
                      {msg.response.claims.map((claim, idx) => (
                        <div
                          key={idx}
                          className="space-y-2.5 rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-4"
                        >
                          <p className="text-sm leading-relaxed text-zinc-100">{claim.text}</p>
                          <div className="flex flex-wrap gap-2">
                            {claim.citations.map((cit) => (
                              <button
                                key={`${cit.chunk_id}-${idx}`}
                                type="button"
                                onClick={() => inspectCitation(cit)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-[#e07a38]/30 bg-[#e07a38]/10 px-2.5 py-1 text-[11px] font-medium text-[#f09b63] hover:bg-[#e07a38]/20 transition cursor-pointer"
                              >
                                <FileText className="h-3 w-3" />
                                {cit.title}
                                {cit.section ? ` · ${cit.section}` : ''}
                                <span className="text-zinc-400">({cit.source_date})</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-300">{msg.content}</p>
                  )}

                  {msg.response?.decision_links && msg.response.decision_links.length > 0 && (
                    <ElectricBorder color="#d99b26" glowColor="#dc4e42" borderRadius={12} glow={0.35}>
                      <div className="space-y-2 rounded-xl bg-[#16130d] p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#eab64d]">
                          <AlertTriangle className="h-4 w-4" />
                          Decision Conflicts & Supersessions Detected
                        </div>
                        <div className="space-y-1.5">
                          {msg.response.decision_links.map((edge) => (
                            <div
                              key={edge.id}
                              className="flex flex-wrap items-center gap-2 text-xs text-zinc-200"
                            >
                              <span className="font-medium text-white">{edge.source_name}</span>
                              <Badge
                                variant={edge.relation === 'CONTRADICTS' ? 'destructive' : 'warning'}
                              >
                                <GitCompare className="h-3 w-3" />
                                {edge.relation}
                              </Badge>
                              <span className="font-medium text-white">{edge.target_name}</span>
                              <span className="text-[11px] text-zinc-400">({edge.title})</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </ElectricBorder>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        ))}

        {errorMsg && (
          <div className="rounded-lg border border-[#dc4e42]/35 bg-[#dc4e42]/10 p-4 text-xs text-[#f0837a]">
            {errorMsg}
          </div>
        )}
      </div>

      <Card className="sticky bottom-4 border-white/15 bg-[#111317]">
        <CardContent className="p-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              askQuestion(question);
            }}
            className="flex gap-2"
          >
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about past decisions, incidents, architecture trade-offs..."
              className="flex-1 border-0 bg-transparent focus:ring-0"
              disabled={status === 'working'}
            />
            <Button type="submit" disabled={status === 'working' || question.trim().length < 3}>
              <Send className="h-4 w-4" />
              Ask
            </Button>
          </form>
        </CardContent>
      </Card>

      {selectedCitation && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/75">
          <div className="h-full w-full max-w-lg overflow-y-auto border-l border-white/15 bg-[#0d0e11] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Badge variant="default">Source Evidence</Badge>
                <h3 className="mt-2 text-lg font-semibold text-white">{selectedCitation.title}</h3>
                <p className="text-xs text-zinc-400">
                  Section: {selectedCitation.section || 'Main'} · Date: {selectedCitation.source_date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCitation(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 rounded-xl border border-white/10 bg-[#111317] p-4">
              {chunkLoading ? (
                <LatticeLoader label="Loading chunk" pattern="dots" color="#e07a38" />
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs text-[#f09b63]">
                    <BookOpen className="h-4 w-4" />
                    Project: {chunkDetail?.project_name || 'N/A'}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-zinc-200">
                    {chunkDetail?.content}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
