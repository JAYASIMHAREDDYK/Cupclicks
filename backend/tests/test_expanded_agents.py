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
