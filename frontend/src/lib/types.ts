export type NodeType = 'Project' | 'Decision' | 'Issue' | 'Person' | 'Date' | string;
export type RelationType = 'SUPERSEDES' | 'SOLVED_BY' | 'CONTRADICTS' | string;

export interface HealthResponse {
  status: 'healthy' | 'degraded' | string;
  database: 'operational' | 'unavailable' | 'not_configured' | string;
  database_ms?: number;
  ai?: {
    mode: 'demo' | 'cloud' | string;
    generation: 'extractive' | 'configured' | 'not_configured' | string;
    fallback: string;
  };
}

export interface AnalyticsOverview {
  documents: number;
  projects: number;
  chunks: number;
}

export interface DocumentItem {
  id: string;
  title: string;
  project_name: string;
  department: string;
  created_at: string;
}

export interface ChunkDetail {
  title: string;
  project_name: string;
  content: string;
  section: string | null;
}

export interface IngestResult {
  document_id: string;
  chunks: number;
  status: string;
}

export interface CitationSource {
  document_id: string;
  chunk_id: string;
  title: string;
  section: string | null;
  source_date: string;
}

export interface QueryClaim {
  text: string;
  citations: CitationSource[];
}

export interface GraphNodeItem {
  id: string;
  name: string;
  type: NodeType;
}

export interface GraphEdgeItem {
  id: string;
  source: string;
  target: string;
  source_name: string;
  target_name: string;
  source_type: NodeType;
  target_type: NodeType;
  relation: RelationType;
  document_id: string;
  chunk_id: string;
  title: string;
  section: string | null;
}

export interface GraphResponse {
  nodes: GraphNodeItem[];
  links: GraphEdgeItem[];
}

export interface QueryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface QueryResponse {
  answer: string;
  claims: QueryClaim[];
  mode: string;
  decision_links: GraphEdgeItem[];
}

export interface RadarAlert {
  alert_key: string;
  project_name: string;
  source: CitationSource;
  excerpt: string;
  reason: string;
  similarity: number;
  recommended_action?: string;
  provider_used?: string;
}

export interface DiscoveryCheckResponse {
  alert: RadarAlert | null;
}

export interface SolutionScores {
  correctness: number;
  performance: number;
  maintainability: number;
  security: number;
}

export interface AIProposedFix {
  mode: 'demo' | 'ai_proposed' | string;
  suggested_fix: string;
  rationale?: string;
  tests_to_run?: string[];
  correctness?: number;
  performance?: number;
  maintainability?: number;
  security?: number;
  provider_used?: string;
  review?: {
    original_assessment?: string;
    ai_proposed_improvement?: string;
    potential_benefits?: string[];
    potential_risks?: string[];
    feasibility_notes?: string;
    scores?: SolutionScores;
    validation_status?: string;
    related_historical_sources?: string[];
  };
}

export interface SolutionRecord {
  id: string;
  project_name: string;
  problem_description: string;
  original_fix: string;
  ai_proposed_fix: AIProposedFix | null;
  verified_fix: string | null;
  status: 'pending' | 'approved' | 'rejected' | string;
  created_at: string;
}
