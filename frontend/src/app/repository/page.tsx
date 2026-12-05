'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CheckCircle2,
  Database,
  FileText,
  FolderKanban,
  Search,
  UploadCloud,
} from 'lucide-react';
import { echoApi, SANDBOX_DATA } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { DocumentItem, IngestResult } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LatticeLoader } from '@/components/reactbits/SafeClientEffects';

export default function RepositoryPage() {
  const { apiBaseUrl, token, department, demoMode } = useAuth();
  const queryClient = useQueryClient();

  const [file, setFile] = useState<File | null>(null);
  const [projectName, setProjectName] = useState('');
  const [sourceDate, setSourceDate] = useState('');
  const [deptOverride, setDeptOverride] = useState('');
  const [search, setSearch] = useState('');
  const [ingestStatus, setIngestStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [ingestResult, setIngestResult] = useState<IngestResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [localDocs, setLocalDocs] = useState<DocumentItem[]>([]);

  const docsQuery = useQuery({
    queryKey: ['documents', apiBaseUrl, token, demoMode],
    queryFn: async () => {
      if (demoMode && !token) return SANDBOX_DATA.documents;
      if (!token) return [];
      return echoApi.documents({ baseUrl: apiBaseUrl, token });
    },
    retry: false,
  });

  const allDocs = [...localDocs, ...(docsQuery.data ?? [])];
  const filteredDocs = allDocs.filter((d) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      d.title.toLowerCase().includes(q) ||
      d.project_name.toLowerCase().includes(q) ||
      d.department.toLowerCase().includes(q)
    );
  });

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !projectName.trim()) return;

    setIngestStatus('working');
    setErrorMsg('');
    setIngestResult(null);

    try {
      if (demoMode && !token) {
        await new Promise((r) => setTimeout(r, 600));
        const mockId = `doc-${Date.now()}`;
        setLocalDocs((prev) => [
          {
            id: mockId,
            title: file.name,
            project_name: projectName.trim(),
            department: deptOverride.trim() || department || 'engineering',
            created_at: new Date().toISOString(),
          },
          ...prev,
        ]);
        setIngestResult({ document_id: mockId, chunks: 4, status: 'indexed' });
      } else {
        if (!token) {
          throw new Error('Connect a Bearer/Demo token or enable Sandbox Preview in the sidebar.');
        }
        const res = await echoApi.ingestDocument(
          { baseUrl: apiBaseUrl, token },
          {
            file,
            projectName: projectName.trim(),
            sourceDate: sourceDate || undefined,
            department: deptOverride.trim() || undefined,
          }
        );
        setIngestResult(res);
        await queryClient.invalidateQueries({ queryKey: ['documents'] });
        await queryClient.invalidateQueries({ queryKey: ['analytics'] });
        await queryClient.invalidateQueries({ queryKey: ['graph'] });
      }
      setIngestStatus('done');
      setFile(null);
    } catch (err) {
      setIngestStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Document ingestion failed');
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Badge variant="default">
            <Database className="h-3 w-3" />
            Memory Engine
          </Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Knowledge Vault & Document Ingestion
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Upload postmortems, ADRs, and incident logs to chunk, embed, and extract provenance
            graph edges.
          </p>
        </div>

        {ingestStatus !== 'idle' && (
          <div className="rounded-lg border border-white/10 bg-[#111317] px-4 py-2">
            <LatticeLoader
              status={ingestStatus}
              pattern="sweep"
              grid={4}
              label="Embedding & extracting edges"
              doneLabel="Indexed in"
              errorLabel="Failed in"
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
            <CardTitle>Ingest New Document</CardTitle>
            <CardDescription>
              Supports Markdown, TXT, PDF, or JSON specs via POST /api/ingest/
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleIngest} className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-[#0b0c0f] p-6 text-center transition hover:border-[#e07a38]/60 hover:bg-[#14161b]">
                <UploadCloud className="h-7 w-7 text-[#e07a38]" />
                <span className="mt-2 text-xs font-medium text-zinc-200">
                  {file ? file.name : 'Click to select a file (.md, .txt, .pdf, .json)'}
                </span>
                <span className="mt-1 text-[11px] text-zinc-500">
                  {file ? `${(file.size / 1024).toFixed(1)} KB ready` : 'Parsed & chunked by section'}
                </span>
                <input
                  type="file"
                  className="hidden"
                  accept=".md,.markdown,.txt,.pdf,.json,.csv"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Project Name *
                </label>
                <Input
                  required
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g. Atlas Payments"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Original Date
                  </label>
                  <Input
                    type="date"
                    value={sourceDate}
                    onChange={(e) => setSourceDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Department (optional)
                  </label>
                  <Input
                    value={deptOverride}
                    onChange={(e) => setDeptOverride(e.target.value)}
                    placeholder={department || 'engineering'}
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={!file || !projectName.trim() || ingestStatus === 'working'}
              >
                <UploadCloud className="h-4 w-4" />
                {ingestStatus === 'working' ? 'Indexing...' : 'Upload & Index Document'}
              </Button>

              {ingestResult && (
                <div className="flex items-center gap-2 rounded-lg border border-[#34a875]/35 bg-[#34a875]/10 p-3 text-xs text-[#5fd19d]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    Indexed <strong>{ingestResult.chunks}</strong> chunks (ID:{' '}
                    <code className="font-mono">{ingestResult.document_id.slice(0, 8)}</code>)
                  </span>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-lg border border-[#dc4e42]/35 bg-[#dc4e42]/10 p-3 text-xs text-[#f0837a]">
                  {errorMsg}
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Indexed Knowledge Repository</CardTitle>
              <CardDescription>
                {filteredDocs.length} visible documents scoped to your department
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search repository..."
                className="h-9 pl-9 text-xs"
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {filteredDocs.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#0b0c0f] p-10 text-center text-xs text-zinc-400">
                {token || demoMode
                  ? 'No indexed documents found.'
                  : 'Connect a Bearer/Demo token or enable Sandbox Preview to inspect documents.'}
              </div>
            ) : (
              filteredDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-4 transition hover:border-white/20 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#e07a38]" />
                      <span className="text-sm font-medium text-white">{doc.title}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <FolderKanban className="h-3.5 w-3.5 text-[#6c8ebf]" />
                        {doc.project_name}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                        {new Date(doc.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <Badge variant="secondary" className="self-start sm:self-center">
                    {doc.department}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
