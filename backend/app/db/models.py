"""API contracts for the PostgreSQL tables defined in sql/001_schema.sql."""
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field

NodeType = Literal["Project", "Decision", "Issue", "Person", "Date"]
Relation = Literal["SUPERSEDES", "SOLVED_BY", "CONTRADICTS"]

class Link(BaseModel):
    source: str = Field(min_length=1, max_length=180)
    source_type: NodeType
    target: str = Field(min_length=1, max_length=180)
    target_type: NodeType
    relation: Relation

class Extraction(BaseModel):
    links: list[Link] = Field(default_factory=list, max_length=12)

class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)

class Query(BaseModel):
    question: str = Field(min_length=3, max_length=3000)
    history: list[Turn] = Field(default_factory=list, max_length=6)

class RadarCheck(BaseModel):
    project_name: str = Field(min_length=1, max_length=120)
    context: str = Field(min_length=10, max_length=4000)

class Feedback(BaseModel):
    alert_key: UUID
    is_helpful: bool

class SolutionCreate(BaseModel):
    project_name: str = Field(min_length=1, max_length=120)
    problem_description: str = Field(min_length=3, max_length=4000)
    original_fix: str = Field(min_length=3, max_length=6000)

class Verification(BaseModel):
    status: Literal["approved", "rejected"]
    verified_fix: str | None = Field(default=None, max_length=6000)

class Claim(BaseModel):
    text: str = Field(min_length=1, max_length=850)
    sources: list[int] = Field(min_length=1, max_length=4)

class Answer(BaseModel):
    claims: list[Claim] = Field(default_factory=list, max_length=5)