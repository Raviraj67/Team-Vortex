import type {
  AnalyticsOverview,
  ChunkDetail,
  DiscoveryCheckResponse,
  DocumentItem,
  GraphResponse,
  HealthResponse,
  IngestResult,
  QueryResponse,
  QueryTurn,
  SolutionRecord,
} from './types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  token?: string;
}

async function request<T>(
  cfg: ApiClientConfig,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  if (cfg.token) {
    headers.set('Authorization', `Bearer ${cfg.token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${cfg.baseUrl}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      detail = errJson.detail || errJson.message || detail;
    } catch {
      const txt = await res.text().catch(() => '');
      if (txt) detail = txt.slice(0, 200);
    }
    throw new ApiError(res.status, detail);
  }

  return (await res.json()) as T;
}

export const echoApi = {
  health: async (cfg: ApiClientConfig): Promise<HealthResponse> => {
    const res = await fetch(`${cfg.baseUrl}/health`, { cache: 'no-store' });
    const data = await res.json().catch(() => null);
    if (data && typeof data === 'object' && 'status' in data) {
      return data as HealthResponse;
    }
    if (!res.ok) {
      throw new ApiError(res.status, `HTTP ${res.status}`);
    }
    return data as HealthResponse;
  },

  analytics: (cfg: ApiClientConfig) => request<AnalyticsOverview>(cfg, '/api/analytics/'),

  documents: (cfg: ApiClientConfig) => request<DocumentItem[]>(cfg, '/api/ingest/documents'),

  chunkDetail: (cfg: ApiClientConfig, documentId: string, chunkId: string) =>
    request<ChunkDetail>(cfg, `/api/ingest/documents/${documentId}/chunks/${chunkId}`),

  ingestDocument: (
    cfg: ApiClientConfig,
    payload: { file: File; projectName: string; sourceDate?: string; department?: string }
  ) => {
    const form = new FormData();
    form.append('file', payload.file);
    form.append('project_name', payload.projectName);
    if (payload.sourceDate) form.append('source_date', payload.sourceDate);
    if (payload.department) form.append('department', payload.department);
    return request<IngestResult>(cfg, '/api/ingest/', {
      method: 'POST',
      body: form,
    });
  },

  query: (cfg: ApiClientConfig, question: string, history: QueryTurn[] = []) =>
    request<QueryResponse>(cfg, '/api/query/', {
      method: 'POST',
      body: JSON.stringify({ question, history }),
    }),

  graph: (cfg: ApiClientConfig) => request<GraphResponse>(cfg, '/api/graph/'),

  discoveryCheck: (cfg: ApiClientConfig, projectName: string, context: string) =>
    request<DiscoveryCheckResponse>(cfg, '/api/discovery/check', {
      method: 'POST',
      body: JSON.stringify({ project_name: projectName, context }),
    }),

  discoveryFeedback: (cfg: ApiClientConfig, alertKey: string, isHelpful: boolean) =>
    request<{ saved: boolean }>(cfg, '/api/discovery/feedback', {
      method: 'POST',
      body: JSON.stringify({ alert_key: alertKey, is_helpful: isHelpful }),
    }),

  listSolutions: (cfg: ApiClientConfig) => request<SolutionRecord[]>(cfg, '/api/solutions/'),

  createSolution: (
    cfg: ApiClientConfig,
    payload: { project_name: string; problem_description: string; original_fix: string }
  ) =>
    request<SolutionRecord>(cfg, '/api/solutions/', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifySolution: (
    cfg: ApiClientConfig,
    solutionId: string,
    payload: { status: 'approved' | 'rejected'; verified_fix?: string | null }
  ) =>
    request<SolutionRecord>(cfg, `/api/solutions/${solutionId}/verify`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  reReviewSolution: (cfg: ApiClientConfig, solutionId: string) =>
    request<SolutionRecord>(cfg, `/api/solutions/${solutionId}/review`, {
      method: 'POST',
    }),
};

// Realistic Sandbox Preview Dataset (only used when user explicitly enables Demo Preview mode)
export const SANDBOX_DATA = {
  analytics: {
    documents: 14,
    projects: 5,
    chunks: 86,
  } satisfies AnalyticsOverview,
  documents: [
    {
      id: '11111111-1111-1111-1111-111111111101',
      title: 'postmortem-checkout-timeout-2025.md',
      project_name: 'Atlas Payments',
      department: 'engineering',
      created_at: '2026-11-18T09:30:00Z',
    },
    {
      id: '11111111-1111-1111-1111-111111111102',
      title: 'adr-014-pgvector-hybrid-search.md',
      project_name: 'Project Echo',
      department: 'engineering',
      created_at: '2026-11-24T14:15:00Z',
    },
    {
      id: '11111111-1111-1111-1111-111111111103',
      title: 'incident-redis-connection-pool.md',
      project_name: 'Phoenix Gateway',
      department: 'platform',
      created_at: '2026-12-01T11:05:00Z',
    },
    {
      id: '11111111-1111-1111-1111-111111111104',
      title: 'security-audit-jwt-rotation.md',
      project_name: 'Identity Mesh',
      department: 'global',
      created_at: '2026-12-03T16:40:00Z',
    },
  ] satisfies DocumentItem[],
  graph: {
    nodes: [
      { id: 'n-alex', name: 'Alex Rivera', type: 'Person' },
      { id: 'n-priya', name: 'Priya Nair', type: 'Person' },
      { id: 'n-marcus', name: 'Marcus Chen', type: 'Person' },
      { id: 'n-atlas', name: 'Atlas Payments', type: 'Project' },
      { id: 'n-phoenix', name: 'Phoenix Gateway', type: 'Project' },
      { id: 'n-echo', name: 'Project Echo', type: 'Project' },
      { id: 'n-issue-pool', name: 'Connection Pool Exhaustion', type: 'Issue' },
      { id: 'n-issue-lock', name: 'Checkout Retry Storm', type: 'Issue' },
      { id: 'n-dec-backoff', name: 'Jittered Exponential Backoff', type: 'Decision' },
      { id: 'n-dec-sync', name: 'Fixed 2s Retry Loop', type: 'Decision' },
      { id: 'n-dec-pgvec', name: 'Hybrid Vector + BM25 Ranking', type: 'Decision' },
      { id: 'n-date-q4', name: '2026-Q4', type: 'Date' },
    ],
    links: [
      {
        id: 'e1',
        source: 'n-issue-lock',
        target: 'n-dec-backoff',
        source_name: 'Checkout Retry Storm',
        target_name: 'Jittered Exponential Backoff',
        source_type: 'Issue',
        target_type: 'Decision',
        relation: 'SOLVED_BY',
        document_id: '11111111-1111-1111-1111-111111111101',
        chunk_id: 'c-101',
        title: 'postmortem-checkout-timeout-2025.md',
        section: 'Remediation',
      },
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
      {
        id: 'e3',
        source: 'n-issue-pool',
        target: 'n-dec-sync',
        source_name: 'Connection Pool Exhaustion',
        target_name: 'Fixed 2s Retry Loop',
        source_type: 'Issue',
        target_type: 'Decision',
        relation: 'CONTRADICTS',
        document_id: '11111111-1111-1111-1111-111111111103',
        chunk_id: 'c-103',
        title: 'incident-redis-connection-pool.md',
        section: 'Root Cause',
      },
      {
        id: 'e4',
        source: 'n-alex',
        target: 'n-atlas',
        source_name: 'Alex Rivera',
        target_name: 'Atlas Payments',
        source_type: 'Person',
        target_type: 'Project',
        relation: 'SOLVED_BY',
        document_id: '11111111-1111-1111-1111-111111111101',
        chunk_id: 'c-101',
        title: 'postmortem-checkout-timeout-2025.md',
        section: 'Owners',
      },
      {
        id: 'e5',
        source: 'n-priya',
        target: 'n-echo',
        source_name: 'Priya Nair',
        target_name: 'Project Echo',
        source_type: 'Person',
        target_type: 'Project',
        relation: 'SOLVED_BY',
        document_id: '11111111-1111-1111-1111-111111111102',
        chunk_id: 'c-104',
        title: 'adr-014-pgvector-hybrid-search.md',
        section: 'Decision',
      },
      {
        id: 'e6',
        source: 'n-echo',
        target: 'n-dec-pgvec',
        source_name: 'Project Echo',
        target_name: 'Hybrid Vector + BM25 Ranking',
        source_type: 'Project',
        target_type: 'Decision',
        relation: 'SOLVED_BY',
        document_id: '11111111-1111-1111-1111-111111111102',
        chunk_id: 'c-104',
        title: 'adr-014-pgvector-hybrid-search.md',
        section: 'Decision',
      },
      {
        id: 'e7',
        source: 'n-marcus',
        target: 'n-phoenix',
        source_name: 'Marcus Chen',
        target_name: 'Phoenix Gateway',
        source_type: 'Person',
        target_type: 'Project',
        relation: 'SOLVED_BY',
        document_id: '11111111-1111-1111-1111-111111111103',
        chunk_id: 'c-103',
        title: 'incident-redis-connection-pool.md',
        section: 'Response',
      },
      {
        id: 'e8',
        source: 'n-phoenix',
        target: 'n-issue-pool',
        source_name: 'Phoenix Gateway',
        target_name: 'Connection Pool Exhaustion',
        source_type: 'Project',
        target_type: 'Issue',
        relation: 'CONTRADICTS',
        document_id: '11111111-1111-1111-1111-111111111103',
        chunk_id: 'c-103',
        title: 'incident-redis-connection-pool.md',
        section: 'Impact',
      },
      {
        id: 'e9',
        source: 'n-dec-backoff',
        target: 'n-date-q4',
        source_name: 'Jittered Exponential Backoff',
        target_name: '2026-Q4',
        source_type: 'Decision',
        target_type: 'Date',
        relation: 'SUPERSEDES',
        document_id: '11111111-1111-1111-1111-111111111104',
        chunk_id: 'c-105',
        title: 'security-audit-jwt-rotation.md',
        section: 'Timeline',
      },
    ],
  } satisfies GraphResponse,
  solutions: [
    {
      id: '22222222-2222-2222-2222-222222222201',
      project_name: 'Atlas Payments',
      problem_description:
        'Upstream payment gateway spikes caused synchronous worker threads to hang on a fixed 2s retry loop, exhausting DB pool.',
      original_fix:
        'Increased PostgreSQL max_connections from 100 to 250 and added a 3-attempt retry wrapper around charge().',
      ai_proposed_fix: {
        mode: 'ai_proposed',
        suggested_fix:
          'Keep max_connections bounded behind PgBouncer, replace fixed retry with full-jitter exponential backoff + circuit breaker, and enforce idempotency keys on charge().',
        rationale:
          'Raising DB connections masks pool exhaustion and risks OOM under burst traffic; retry without jitter amplifies thundering herd.',
        correctness: 7,
        performance: 5,
        maintainability: 6,
        security: 8,
        provider_used: 'gemini (gemini-3.5-flash-lite)',
        review: {
          original_assessment:
            'Raising max_connections temporarily relieved saturation, but retries without jitter or idempotency keys increase duplicate charge risk.',
          ai_proposed_improvement:
            'Adopt bounded pool + PgBouncer transaction pooling, full-jitter exponential backoff (cap 8s), and mandatory Idempotency-Key header persistence.',
          potential_benefits: [
            'Eliminates synchronized retry storms during upstream brownouts',
            'Prevents duplicate payment capture during network timeouts',
            'Reduces PostgreSQL memory footprint by ~40% under load',
          ],
          potential_risks: [
            'Requires idempotency table migration and TTL cleanup job',
            'Circuit breaker threshold misconfiguration could fail fast prematurely',
          ],
          feasibility_notes:
            'Low migration risk; can roll out behind a per-merchant feature flag within one sprint.',
          scores: { correctness: 7, performance: 5, maintainability: 6, security: 8 },
          validation_status: 'Requires testing',
          related_historical_sources: ['postmortem-checkout-timeout-2025.md', 'incident-redis-connection-pool.md'],
        },
      },
      verified_fix: null,
      status: 'pending',
      created_at: '2026-12-04T10:12:00Z',
    },
    {
      id: '22222222-2222-2222-2222-222222222202',
      project_name: 'Project Echo',
      problem_description: 'Vector-only search missed exact error codes like ERR_POOL_TIMEOUT in incident queries.',
      original_fix: 'Combined 0.85 pgvector cosine similarity with 0.15 PostgreSQL ts_rank BM25 hybrid scoring.',
      ai_proposed_fix: {
        mode: 'ai_proposed',
        suggested_fix:
          'Preserve hybrid 0.85/0.15 weighting and add query-time exact token boost for uppercase error codes.',
        rationale: 'Hybrid scoring already solves semantic + lexical recall cleanly.',
        correctness: 9,
        performance: 9,
        maintainability: 8,
        security: 9,
        provider_used: 'gemini (gemini-3.5-flash-lite)',
        review: {
          original_assessment: 'Solid, minimal-complexity hybrid retrieval implementation with clean SQL parameterization.',
          ai_proposed_improvement: 'Add an exact-match trigram fallback for error identifiers when ts_rank returns 0.',
          potential_benefits: ['Higher recall on stack-trace error codes', 'Zero extra infrastructure cost'],
          potential_risks: ['Minimal index write amplification on GIN trigram index'],
          feasibility_notes: 'Ready for staging verification.',
          scores: { correctness: 9, performance: 9, maintainability: 8, security: 9 },
          validation_status: 'Requires testing',
          related_historical_sources: ['adr-014-pgvector-hybrid-search.md'],
        },
      },
      verified_fix: 'Deployed hybrid 0.85 vector + 0.15 ts_rank with GIN index; p95 latency 18ms.',
      status: 'approved',
      created_at: '2026-12-02T15:45:00Z',
    },
  ] satisfies SolutionRecord[],
};
