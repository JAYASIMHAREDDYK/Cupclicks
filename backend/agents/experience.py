"""Assess role relevance and merge verified employment periods."""

from dataclasses import dataclass

from backend.agents.matching import Decisions, periods_union
from backend.agents.normalisation import CONFLICTS, canonical, mentions
from backend.agents.validation import employment_interval
from backend.schemas import CandidateProfile, ExperienceAssessment, JobRequirements
from backend.services.codex_provider import InferenceError


@dataclass(frozen=True)
class ExperienceInput:
    profile: CandidateProfile
    requirements: JobRequirements
    scoring_date: str


@dataclass(frozen=True)
class ExperienceResult:
    employment: list[ExperienceAssessment]
    months: int | None
    failure: InferenceError | None


INSTRUCTIONS = """Assess each employment entry independently against the job's scope.
Use only verified quotes from that role. Supported means evidence shows relevant
work in the required scope. Unsupported means clearly unrelated work, including
using a different technology when the requirement is technology specific.
Use unclear when duties are insufficient. Do not estimate duration or infer
responsibilities from the title alone. Return the supplied IDs and classifications."""


async def analyze_experience(item: ExperienceInput, infer) -> ExperienceResult:
    profile, requirements = item.profile.model_dump(), item.requirements.model_dump()
    evidence = {row["id"]: row["quote"] for row in profile["evidence"]}
    employment, options, targets = [], [], {}
    failure = None

    def quotes(refs):
        return " ".join(evidence[ref] for ref in refs)

    def offer(category, requirement, refs, assessment):
        key = f"role_{len(targets)}"
        targets[key] = assessment
        options.append(dict(optionId=key, category=category, requirement=requirement["text"],
                            quotes=[evidence[ref] for ref in refs]))

    role_criteria = requirements["responsibilities"] + requirements["mandatorySkills"] + requirements["preferredSkills"]
    if requirements["relevantExperience"]:
        role_criteria.append(requirements["relevantExperience"]["requirement"])
    for role in profile["employment"]:
        quote = quotes(role["evidenceIds"])
        minimum = requirements["relevantExperience"]
        scoped = [r for r in requirements["mandatorySkills"] if minimum and
                  mentions(r["text"], minimum["requirement"]["text"])]
        criteria = scoped or role_criteria
        matched = [r["id"] for r in criteria if mentions(r["text"], quote)]
        disqualified = bool(scoped) and all(
            any(mentions(other, quote) for pair in CONFLICTS if canonical(r["text"]) in pair
                for other in pair if other != canonical(r["text"])) for r in scoped
        )
        relevance = "relevant" if matched else "irrelevant" if disqualified else "undetermined"
        assessment = dict(employmentId=role["id"], relevance=relevance,
                          creditedMonths=None, requirementIds=matched, evidenceIds=role["evidenceIds"])
        if relevance == "undetermined" and role_criteria and quote:
            # Offer a single contextual assessment per role, with the role criteria combined.
            requirement = dict(text="; ".join(r["text"] for r in role_criteria)[:2400], id=None)
            offer("employment", requirement, role["evidenceIds"], assessment)
        employment.append(assessment)

    for start in range(0, len(options), 35):
        batch = options[start:start + 35]
        try:
            result = await infer(INSTRUCTIONS, {"options": batch}, Decisions)
        except InferenceError as exc:
            failure = failure or exc
            continue
        allowed = {option["optionId"] for option in batch}
        for decision in result.decisions:
            if decision.optionId in allowed:
                allowed.remove(decision.optionId)
                if decision.classification in ("supported", "unsupported"):
                    targets[decision.optionId]["relevance"] = (
                        "relevant" if decision.classification == "supported" else "irrelevant"
                    )

    periods = []
    undated = []
    for role, assessment in zip(profile["employment"], employment, strict=True):
        if assessment["relevance"] == "relevant":
            period = employment_interval(role, item.scoring_date)
            if period is not None:
                assessment["creditedMonths"] = min(1200, period[1] - period[0])
                periods.append(period)
            elif role["durationMonths"] is not None:
                assessment["creditedMonths"] = role["durationMonths"]
                undated.append(role["durationMonths"])
    months = periods_union(periods)
    if undated:
        # The maximum is a lower bound when undated roles could overlap all dated roles.
        months = max(months or 0, max(undated))
    if months is None and employment and all(role["relevance"] == "irrelevant" for role in employment):
        months = 0
    return ExperienceResult([ExperienceAssessment.model_validate(row) for row in employment], months, failure)
