"""Distinguish absent source information from failed extraction."""

from dataclasses import dataclass

from backend.schemas import CandidateMatches, CandidateProfile, JobRequirements, MissingInformation


@dataclass(frozen=True)
class MissingInformationInput:
    profile: CandidateProfile | None
    requirements: JobRequirements | None = None
    matches: CandidateMatches | None = None


@dataclass(frozen=True)
class MissingInformationResult:
    findings: list[MissingInformation]
    extraction_failed: bool


def detect_missing(item: MissingInformationInput) -> MissingInformationResult:
    profile = item.profile
    if profile is None:
        return MissingInformationResult([], True)

    findings = {}

    def flag(field, reason="not_stated"):
        findings[field] = MissingInformation(field=field, reason=reason,
                                              detail="No verified value is available for this field.")

    if profile.name is None:
        flag("name")
    for field in ("skills", "employment", "education", "projects", "certifications"):
        if not getattr(profile, field):
            flag(field)
    for index, role in enumerate(profile.employment):
        path = f"employment/{index}"
        if role.startDate is None or (role.endDate is None and not role.ongoing):
            flag(f"{path}/dates", "incomplete")
        if role.employer is None:
            flag(f"{path}/employer", "incomplete")
        if role.role is None:
            flag(f"{path}/role", "incomplete")
    for issue in profile.validationIssues:
        if issue.reason == "contradictory_dates":
            flag(f"{issue.field}/dates", "contradictory")
    if item.requirements and item.requirements.relevantExperience and profile.employment:
        if all(role.durationMonths is None for role in profile.employment):
            flag("employment/durationMonths", "incomplete")
    if item.matches is not None:
        for skill in item.matches.skills:
            if skill.priority == "mandatory" and skill.matchType == "not_evidenced":
                flag(f"requirements/{skill.requirementId}", "incomplete")
        for qualification in item.matches.education:
            if qualification.status == "not_evidenced":
                flag(f"requirements/{qualification.requirementId}", "incomplete")
    # Preserve existing evidence-backed findings on older cached profiles.
    for finding in profile.missingInformation:
        if finding.field not in findings or finding.reason == "contradictory":
            findings[finding.field] = finding
    return MissingInformationResult(list(findings.values()), False)
