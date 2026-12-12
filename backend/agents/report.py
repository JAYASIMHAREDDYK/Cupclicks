"""Use Codex to prioritize pre-verified statements for human review."""

from dataclasses import dataclass

from backend.agents.ranking import VERIFIED_SKILLS
from backend.schemas import CandidateProfile, Ranking, Record, Report
from backend.services.codex_provider import InferenceError
from backend.storage import utc_now


@dataclass(frozen=True)
class ReportInput:
    profile: CandidateProfile
    ranking: Ranking


class ReportSelection(Record):
    candidateId: str
    strengthIds: list[str]
    recommendationIds: list[str]


class ReportSelections(Record):
    selections: list[ReportSelection]


def verified_options(item: ReportInput):
    strengths, review = {}, {}

    def strength(summary, refs):
        if refs:
            strengths[f"s{len(strengths)}"] = dict(summary=summary, evidenceIds=refs)

    def recommendation(summary, reqs, refs):
        review[f"r{len(review)}"] = dict(summary=summary, requirementIds=reqs, evidenceIds=refs)

    for skill in item.ranking.matches.skills:
        if skill.matchType in VERIFIED_SKILLS:
            strength(f"Resume evidence supports {skill.requiredSkill}.", skill.evidenceIds)
        elif skill.matchType == "transferable":
            recommendation(f"Ask how the candidate would apply {skill.candidateSkill} experience to {skill.requiredSkill}.",
                           [skill.requirementId], skill.evidenceIds)
        else:
            recommendation(f"Ask for evidence of {skill.requiredSkill}.", [skill.requirementId], [])
    for experience in item.ranking.matches.employment:
        if experience.relevance == "relevant":
            strength("A prior role shows experience relevant to this job.", experience.evidenceIds)
    for result in item.ranking.matches.projects:
        if result.status == "verified":
            strength("A project supports a stated project requirement.", result.evidenceIds)
        else:
            recommendation("Ask for an example project that addresses the stated requirement.",
                           [result.requirementId], [])
    for result in item.ranking.matches.education:
        if result.status == "verified":
            strength("The resume supports a stated education or qualification requirement.", result.evidenceIds)
        else:
            recommendation("Verify the stated education or qualification requirement.",
                           [result.requirementId], [])
    for missing in item.profile.missingInformation:
        if missing.field == "name":
            continue
        recommendation(f"Confirm missing or incomplete information for {missing.field}.", [], [])
    return strengths, review


async def report_batch(evaluation, inputs: list[ReportInput], infer) -> list[Report]:
    options = {item.ranking.candidateId: verified_options(item) for item in inputs}
    payload = [dict(candidateId=cid, strengths={key: value["summary"] for key, value in strengths.items()},
                    recommendations={key: value["summary"] for key, value in review.items()})
               for cid, (strengths, review) in options.items()]
    error = None
    try:
        output = await infer(
            "For each candidate ID, select up to three grounded strength IDs and up to three "
            "useful human review recommendation IDs, in priority order, from that candidate's "
            "options. Include each candidate once. Do not add facts, names, scores or ranks.",
            {"candidates": payload}, ReportSelections,
        )
        selections = {item.candidateId: item for item in output.selections}
        if len(selections) != len(output.selections) or selections.keys() != options.keys():
            raise InferenceError("schema_violation", "Narrative selections did not correspond to the candidate batch.")
    except InferenceError as exc:
        selections = {}
        error = exc.as_dict()

    reports = []
    for item in inputs:
        ranking = item.ranking
        candidate = ranking.candidateId
        strengths, review = options[candidate]
        fallback = error
        selection = selections.get(candidate)
        if selection and (
            len(selection.strengthIds) > 3 or len(selection.recommendationIds) > 3
            or len(set(selection.strengthIds)) != len(selection.strengthIds)
            or len(set(selection.recommendationIds)) != len(selection.recommendationIds)
            or any(key not in strengths for key in selection.strengthIds)
            or any(key not in review for key in selection.recommendationIds)
            or (strengths and not selection.strengthIds) or (review and not selection.recommendationIds)
        ):
            fallback = InferenceError("schema_violation", "Report selected missing or unknown statements.").as_dict()
        if fallback or selection is None:
            chosen_strengths, chosen_review = list(strengths)[:3], list(review)[:3]
        else:
            chosen_strengths, chosen_review = selection.strengthIds, selection.recommendationIds
        reports.append(Report(
            evaluationId=evaluation["evaluationId"], version=evaluation["version"],
            candidateId=candidate, ranking=ranking, evidence=item.profile.evidence,
            missingInformation=item.profile.missingInformation, validationIssues=item.profile.validationIssues,
            strengths=[strengths[key] for key in chosen_strengths],
            recommendations=[review[key] for key in chosen_review],
            narrativeSource="deterministic_fallback" if fallback else "codex",
            narrativeFailure=fallback, generatedAt=utc_now(),
        ))
    return reports
