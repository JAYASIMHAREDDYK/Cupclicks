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
