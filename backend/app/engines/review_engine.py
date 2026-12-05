"""Echo Improve - Solution Review Engine. Original / AI-proposed / Verified are kept separate."""
from typing import Dict, List, Optional

from app.engines import resilience_engine as llm
from app.engines.schemas import SolutionReviewLLM, SolutionSubmission


def _history_block(items: List[Dict]) -> str:
    if not items:
        return "No similar historical solutions found."
    return "\n\n".join(
        f"[Source {i}] {h['doc_name']} (Project: {h.get('project_name', 'General')})\n{h['content']}"
        for i, h in enumerate(items[:6], 1)
    )


def review_submission(sub: SolutionSubmission, historical_context: Optional[List[Dict]] = None) -> Dict:
    history = historical_context or []
    prompt = f"""
You are Echo Improve, a senior {'engineering' if sub.solution_type == 'technical' else 'operations'} reviewer.
Review the employee's solution fairly and specifically.

EMPLOYEE SUBMISSION
Project: {sub.project_name}  |  Department: {sub.department}  |  Author: {sub.author}
Problem: {sub.problem_description}
Implemented solution: {sub.implemented_solution}
Observed result: {sub.observed_result}
Environment: {sub.environment_details or 'not provided'}

ORGANIZATIONAL MEMORY (past solutions)
{_history_block(history)}

INSTRUCTIONS
1. original_assessment: is the fix sound, what is missing, did the observed result meet the goal?
2. ai_proposed_improvement: one concrete, feasible improvement. These are CANDIDATES, not proven fixes.
   If the real query/schema/plan/data is missing, say what must be inspected first.
3. potential_benefits and potential_risks: concrete (cost, complexity, side effects, security).
4. feasibility_notes: cost, complexity, compatibility with the existing system.
5. scores: rate the ORIGINAL fix 1-10 on correctness, performance, maintainability, security.
   Do not give 10 without evidence; use lower scores when information is missing.
6. validation_status: "Requires testing" for anything technical; "Low risk - review recommended" only for
   clearly low-risk business/process changes.
7. related_source_ids: the N of any [Source N] that informed the review (empty list if none).
Never claim an improvement is verified or measured.
"""
    review, provider = llm.generate_structured(prompt, SolutionReviewLLM)
    data = review.model_dump()

    # Hard rule: nothing is "verified" until a real test/benchmark has run.
    if sub.solution_type == "technical":
        data["validation_status"] = "Requires testing"

    related = [
        history[i - 1]["doc_name"]
        for i in data.pop("related_source_ids")
        if 1 <= i <= min(len(history), 6)
    ]
    data["related_historical_sources"] = sorted(set(related))

    return {
        "review": data,
        "three_tier_record": {
            "original": {
                "author": sub.author,
                "problem": sub.problem_description,
                "solution": sub.implemented_solution,
                "result": sub.observed_result,
                "environment": sub.environment_details,
            },
            "ai_proposed": {
                "improvement": data["ai_proposed_improvement"],
                "benefits": data["potential_benefits"],
                "risks": data["potential_risks"],
                "feasibility": data["feasibility_notes"],
                "scores_for_original": data["scores"],
            },
            "verified": {"status": "Not verified", "evidence": None, "approved_by": None},
        },
        "provider_used": provider,
    }


def review_solution(
    problem: str,
    implemented_solution: str,
    result: str,
    environment: str,
    historical_context: List[Dict],
    project_name: str = "Unknown",
    solution_type: str = "technical",
) -> Dict:
    """Convenience wrapper with plain arguments."""
    return review_submission(
        SolutionSubmission(
            project_name=project_name,
            problem_description=problem,
            implemented_solution=implemented_solution,
            observed_result=result,
            environment_details=environment,
            solution_type=solution_type,
        ),
        historical_context,
    )