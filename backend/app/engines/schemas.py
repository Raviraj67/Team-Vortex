"""Single source of truth for every data contract. Share with Member 2 and 3.

Models used as LLM *output* schemas have no defaults on purpose: Gemini's
structured-output mode handles fully-required schemas most reliably.
"""
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

NodeType = Literal["Person", "Project", "Decision", "Issue", "Solution", "Department"]
Relation = Literal["SOLVED_BY", "SUPERSEDES", "CONTRADICTS", "OWNED_BY", "AFFECTS", "PART_OF"]


# ---------- Memory + Knowledge Graph (LLM output) ----------
class GraphNode(BaseModel):
    id: str = Field(description="snake_case id, e.g. proj_atlas, emp_alex, issue_checkout_timeout")
    label: str = Field(description="Human readable name")
    type: NodeType


class GraphEdge(BaseModel):
    source: str = Field(description="id of the source node")
    target: str = Field(description="id of the target node")
    relation: Relation
    context: str = Field(description="One sentence explaining why this link exists")


class ExtractedKnowledge(BaseModel):
    summary: str = Field(description="2-3 sentence executive summary")
    key_decisions: List[str]
    key_issues: List[str]
    nodes: List[GraphNode]
    edges: List[GraphEdge]


# ---------- Retrieval (LLM output) ----------
class LLMCitation(BaseModel):
    source_id: int = Field(description="Number of the [Source N] block that supports the claim")
    quote: str = Field(description="Short exact quote copied from that source")


class RAGLLMOutput(BaseModel):
    answer: str
    citations: List[LLMCitation]
    has_conflict: bool
    conflict_note: str
    confidence: float = Field(ge=0.0, le=1.0)


# ---------- Decision Intelligence (LLM output) ----------
class DecisionRecord(BaseModel):
    decision: str
    source_id: int
    date_hint: str = Field(description="Date or period mentioned, or 'unknown'")
    status: Literal["Active", "Superseded", "Contradicted", "Unclear"]


class DecisionConflict(BaseModel):
    description: str
    source_ids: List[int]


class DecisionAnalysis(BaseModel):
    topic_summary: str
    decisions: List[DecisionRecord]
    conflicts: List[DecisionConflict]
    current_position: str = Field(description="Which decision currently stands, or 'unclear'")


# ---------- Echo Improve (input + LLM output) ----------
class SolutionSubmission(BaseModel):
    project_name: str
    department: str = "Engineering"
    author: str = "unknown"
    problem_description: str
    implemented_solution: str
    observed_result: str
    environment_details: Optional[str] = ""
    solution_type: Literal["technical", "business"] = "technical"


class SolutionScores(BaseModel):
    correctness: int = Field(ge=1, le=10)
    performance: int = Field(ge=1, le=10)
    maintainability: int = Field(ge=1, le=10)
    security: int = Field(ge=1, le=10)


class SolutionReviewLLM(BaseModel):
    original_assessment: str
    ai_proposed_improvement: str
    potential_benefits: List[str]
    potential_risks: List[str]
    feasibility_notes: str
    scores: SolutionScores
    validation_status: Literal["Requires testing", "Low risk - review recommended"]
    related_source_ids: List[int]


# ---------- Forgotten Knowledge Discovery (LLM output) ----------
class DiscoveryLLMOutput(BaseModel):
    should_notify: bool
    relevance_score: float = Field(ge=0.0, le=1.0)
    matched_source_id: int
    why_relevant: str
    recommended_action: str


# ---------- Enterprise ----------
class UserContext(BaseModel):
    user_id: str
    name: str = ""
    role: Literal["Admin", "Manager", "Employee"] = "Employee"
    department: str = "General"
    extra_departments: List[str] = []