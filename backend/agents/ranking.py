"""Deterministic ranking and version-to-version explanations."""

from dataclasses import dataclass
from fractions import Fraction

from backend.schemas import CATEGORIES, CandidateMatches, JobRequirements, Ranking, ScoringWeights
from backend.services.codex_provider import InferenceError

VERIFIED_SKILLS = {"exact", "alias", "contextual"}


@dataclass(frozen=True)
class RankingInput:
    requirements: JobRequirements
    weights: ScoringWeights
    candidates: dict[str, CandidateMatches]


def fraction_of(values, check):
    return Fraction(sum(check(value) for value in values), len(values)) if values else Fraction(0)


def rank(item: RankingInput) -> list[Ranking]:
    reqs = item.requirements
    minimum = reqs.relevantExperience.minimumMonths if reqs.relevantExperience else None
    applies = dict(mandatorySkills=bool(reqs.mandatorySkills), relevantExperience=bool(minimum),
                   preferredSkills=bool(reqs.preferredSkills), relevantProjects=bool(reqs.projectExpectations),
                   education=bool(reqs.education))
    active = {key: Fraction(str(value)) if applies[key] else Fraction(0)
              for key, value in item.weights.model_dump().items()}
    total = sum(active.values())
    if not total:
        raise InferenceError("invalid_job_requirements", "No verified scoring category has positive weight.")
    rows = []
    for candidate_id, matches in item.candidates.items():
        raw = dict(
            mandatorySkills=fraction_of([s for s in matches.skills if s.priority == "mandatory"],
                                        lambda s: s.matchType in VERIFIED_SKILLS),
            relevantExperience=min(Fraction(matches.relevantExperienceMonths or 0, minimum), 1)
                if minimum else Fraction(0),
            preferredSkills=fraction_of([s for s in matches.skills if s.priority == "preferred"],
                                        lambda s: s.matchType in VERIFIED_SKILLS),
            relevantProjects=fraction_of(matches.projects, lambda r: r.status == "verified"),
            education=fraction_of(matches.education, lambda r: r.status == "verified"),
        )
        contributions = {}
        score = Fraction(0)
        for key, value in raw.items():
            weight = active[key] * 100 / total
            points = weight * value
            score += points
            contributions[key] = dict(applicable=applies[key], rawFraction=float(value) if applies[key] else None,
                                      effectiveWeight=round(float(weight), 2), points=round(float(points), 2))
        rows.append((score, raw["mandatorySkills"], candidate_id, matches, contributions))
    rows.sort(key=lambda row: (-row[0], -row[1], row[2]))
    return [Ranking(candidateId=cid, rank=index, score=round(float(score), 2), matches=matches,
                    breakdown=contributions)
            for index, (score, _, cid, matches, contributions) in enumerate(rows, start=1)]


def _requirements_for(requirements, category):
    if category == "relevantExperience":
        return ([requirements["relevantExperience"]["requirement"]["id"]]
                if requirements["relevantExperience"] else []) + [row["id"] for row in requirements["responsibilities"]]
    key = "projectExpectations" if category == "relevantProjects" else category
    return [row["id"] for row in requirements[key]]


def compare_rankings(previous, current, previous_requirements, current_requirements):
    old = {item["candidateId"]: item for item in previous}
    new = {item["candidateId"]: item for item in current}
    result = []
    for candidate in sorted(old.keys() | new.keys()):
        before, after = old.get(candidate), new.get(candidate)
        old_rank, new_rank = (before["rank"] if before else None), (after["rank"] if after else None)
        old_score, new_score = (before["score"] if before else None), (after["score"] if after else None)
        reasons = []
        if before is None or after is None:
            reasons.append(dict(category=None, kind="candidate_availability_changed",
                                summary="Ranking availability changed between versions.", candidateEvidenceIds=[],
                                previousRequirementIds=[], currentRequirementIds=[]))
        else:
            for category in CATEGORIES:
                prior = before["breakdown"][category]
                updated = after["breakdown"][category]
                prior_ids = _requirements_for(previous_requirements, category)
                updated_ids = _requirements_for(current_requirements, category)
                if prior == updated and set(prior_ids) == set(updated_ids):
                    continue
                if category in ("mandatorySkills", "preferredSkills"):
                    priority = "mandatory" if category == "mandatorySkills" else "preferred"
                    matches = [row for row in after["matches"]["skills"] if row["priority"] == priority]
                else:
                    field = {"relevantExperience": "employment", "relevantProjects": "projects", "education": "education"}[category]
                    matches = after["matches"][field]
                evidence = sorted({ref for row in matches for ref in row["evidenceIds"]})
                kind = ("requirement_changed" if set(prior_ids) != set(updated_ids)
                        else "evidence_match_changed" if prior["rawFraction"] != updated["rawFraction"]
                        else "weight_changed")
                if prior["points"] == updated["points"]:
                    summary = f'The category contribution remained {updated["points"]:.2f} points.'
                else:
                    summary = f'Category contribution changed from {prior["points"]:.2f} to {updated["points"]:.2f} points.'
                reasons.append(dict(category=category, kind=kind, summary=summary,
                                    candidateEvidenceIds=evidence, previousRequirementIds=prior_ids,
                                    currentRequirementIds=updated_ids))
            if old_rank != new_rank and not reasons:
                reasons.append(dict(category=None, kind="rank_order_changed",
                                    summary="The candidate moved relative to other candidates.",
                                    candidateEvidenceIds=[], previousRequirementIds=[], currentRequirementIds=[]))
        result.append(dict(candidateId=candidate, previousRank=old_rank, currentRank=new_rank,
                           previousScore=old_score, currentScore=new_score,
                           rankDelta=old_rank - new_rank if before and after else None,
                           scoreDelta=round(new_score - old_score, 2) if before and after else None,
                           reasons=reasons))
    return result
