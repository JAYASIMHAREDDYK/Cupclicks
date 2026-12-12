"""Convert a stored document into redacted, page-indexed source text."""

from dataclasses import dataclass

from backend.services.documents import ResumeText, parse_resume


@dataclass(frozen=True)
class ParsingInput:
    filename: str
    content: bytes


def parse_document(item: ParsingInput) -> ResumeText:
    return parse_resume(item.filename, item.content)
