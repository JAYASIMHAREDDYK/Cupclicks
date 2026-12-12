"""Verify a report against trusted profile evidence and computed rankings."""

from dataclasses import dataclass

from backend.agents.report import ReportInput, verified_options
from backend.schemas import Report, RuntimeFailure
from backend.storage import utc_now


@dataclass(frozen=True)
class ReportVerificationInput:
    evaluation_id: str
    version: int
    trusted: ReportInput
    draft: dict | None


@dataclass(frozen=True)
class ReportVerificationResult:
    report: Report
    corrected: bool


def verify_report(item: ReportVerificationInput) -> ReportVerificationResult:
    trusted, draft = item.trusted, item.draft or {}
    profile, ranking = trusted.profile, trusted.ranking
    strengths, recommendations = verified_options(trusted)
    canonical = {
        "evaluationId": item.evaluation_id, "version": item.version, "candidateId": ranking.candidateId,
        "ranking": ranking.model_dump(), "missingInformation": [row.model_dump() for row in profile.missingInformation],
        "validationIssues": [row.model_dump() for row in profile.validationIssues],
        "evidence": [row.model_dump() for row in profile.evidence],
    }
    def approved(field, options):
        rows = draft.get(field)
        return (isinstance(rows, list) and len(rows) <= 3
                and all(row in options.values() for row in rows)
                and all(row not in rows[:index] for index, row in enumerate(rows))
                and (bool(rows) or not options))
    try:
        parsed = Report.model_validate(draft)
        valid_source = (parsed.narrativeSource == "deterministic_fallback") == (parsed.narrativeFailure is not None)
    except ValueError:
        valid_source = False
    ok = (valid_source and all(draft.get(key) == value for key, value in canonical.items())
          and approved("strengths", strengths) and approved("recommendations", recommendations))
    if ok:
        return ReportVerificationResult(parsed, False)
    failure = RuntimeFailure(code="schema_violation", message="Report did not match verified screening evidence.",
                             retryable=False)
    report = Report(**canonical, strengths=list(strengths.values())[:3],
                    recommendations=list(recommendations.values())[:3],
                    narrativeSource="deterministic_fallback", narrativeFailure=failure, generatedAt=utc_now())
    return ReportVerificationResult(report, True)
