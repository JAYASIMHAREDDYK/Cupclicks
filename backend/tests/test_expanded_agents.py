from backend.agents.parsing import ParsingInput, parse_document


def test_document_parser_preserves_unpaginated_source_and_redacts_contacts():
    result = parse_document(ParsingInput("resume.txt", b"Name: Sample Applicant\nSkills: Python\nuser@example.invalid"))
    assert result.name == "Sample Applicant"
    assert result.pages[0]["page"] is None
    assert "Python" in result.pages[0]["text"]
    assert "user@example.invalid" not in result.pages[0]["text"]


def test_normalisation_keeps_distinct_technologies():
    from backend.agents.normalisation import canonical, mentions

    assert canonical("Postgres") == canonical("PostgreSQL")
    assert canonical("Java") != canonical("JavaScript")
    assert not mentions("React", "React Native")
    assert not mentions("SQL", "NoSQL")


def test_missing_information_distinguishes_extraction_failure():
    from backend.agents.missing_information import MissingInformationInput, detect_missing
    from backend.schemas import CandidateProfile

    failure = detect_missing(MissingInformationInput(None))
    assert failure.extraction_failed and failure.findings == []
    profile = CandidateProfile(candidateId="doc", name=None, skills=[], employment=[],
                               education=[], projects=[], certifications=[], evidence=[],
                               validationIssues=[], missingInformation=[])
    result = detect_missing(MissingInformationInput(profile))
    assert not result.extraction_failed
    assert {"name", "skills", "employment", "education"} <= {row.field for row in result.findings}


def test_experience_union_does_not_double_count_overlapping_roles():
    from backend.agents.experience import periods_union

    assert periods_union([(0, 12), (4, 16), (18, 20)]) == 18


def test_report_verification_replaces_forged_score_and_claim():
    from backend.agents.report import ReportInput
    from backend.agents.report_verification import ReportVerificationInput, verify_report
    from backend.schemas import CandidateMatches, CandidateProfile, Ranking

    profile = CandidateProfile(candidateId="doc", name=None, skills=[], employment=[], education=[], projects=[],
                               certifications=[], evidence=[], missingInformation=[], validationIssues=[])
    contribution = dict(applicable=False, rawFraction=None, effectiveWeight=0, points=0)
    rank = Ranking(candidateId="doc", rank=1, score=0,
                   matches=CandidateMatches(skills=[], employment=[], relevantExperienceMonths=None,
                                            projects=[], education=[]),
                   breakdown={key: contribution for key in
                              ("mandatorySkills", "relevantExperience", "preferredSkills", "relevantProjects", "education")})
    trusted = ReportInput(profile, rank)
    draft = verify_report(ReportVerificationInput("eval", 1, trusted, None)).report.model_dump()
    draft["ranking"]["score"] = 100
    draft["strengths"] = [{"summary": "Fabricated skill", "evidenceIds": ["invented"]}]
    result = verify_report(ReportVerificationInput("eval", 1, trusted, draft))
    assert result.corrected and result.report.ranking.score == 0
    assert result.report.strengths == []


def test_supervisor_rejects_incomplete_publication():
    import pytest
    from backend.agents.supervisor import PublicationInput, Supervisor
    from backend.services.codex_provider import InferenceError

    supervisor = Supervisor()
    assert supervisor.route(["doc"]) == "retry"
    supervisor.publish(PublicationInput(("doc", "bad"), ("doc",), ("doc",), ("bad",)))
    with pytest.raises(InferenceError):
        supervisor.publish(PublicationInput(("doc",), ("doc",), (), ()))
