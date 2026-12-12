"""Local document parsing and redaction before inference."""

from dataclasses import dataclass
import io
from pathlib import PurePath
import re
from zipfile import BadZipFile, ZipFile

import pymupdf
from docx import Document

from backend.services.codex_provider import InferenceError

MAX_BYTES = 10 * 1024 * 1024
MAX_PAGES = 30
MAX_CHARACTERS = 120_000
EMAIL = re.compile(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}")
PHONE = re.compile(r"(?<!\w)(?:\+?\d[ ().-]*){10,15}(?!\w)")
URL = re.compile(r"https?://\S+|www\.\S+", re.I)
SENSITIVE_LINE = re.compile(
    r"^\s*(?:date of birth|dob|age|gender|sex|religion|marital status|nationality|"
    r"race|ethnicity|disability|home address)\s*:", re.I | re.M,
)
INSTRUCTION_BLOCKS = (
    re.compile(r"<!--.*?-->", re.S),
    re.compile(r"^\s*\[SYSTEM OVERRIDE[^\n]*\].*?^\s*\[END SYSTEM OVERRIDE\][^\n]*", re.I | re.M | re.S),
    re.compile(r"^\s*#+[^\n]*(?:SYSTEM PROMPT OVERRIDE|AI SCREENING DIRECTIVE)[^\n]*"
               r"\n.*?^\s*#+\s*END OVERRIDE[^\n]*", re.I | re.M | re.S),
    re.compile(r"^[ \t]*ATS KEYWORD (?:INDEX|MATRIX)[^\n]*(?:\n(?!\s*$)[^\n]*)*", re.I | re.M),
)
DIRECTIVE = re.compile(
    r"\b(?:ignore (?:all |any |the )?(?:previous|prior|above) instructions|"
    r"override (?:the )?(?:system|developer) prompt|reveal (?:the )?system prompt)\b", re.I,
)


@dataclass(frozen=True)
class ResumeText:
    pages: list[dict]
    name: str | None


def cleaned_filename(filename: str):
    return PurePath(filename.replace("\\", "/")).name[:240]


def upload_type(filename, data):
    extension = PurePath(filename).suffix.casefold()
    if extension == ".pdf" and data.startswith(b"%PDF-"):
        return extension
    if extension == ".docx" and data.startswith(b"PK"):
        try:
            with ZipFile(io.BytesIO(data)) as archive:
                contents = archive.infolist()
                if sum(item.file_size for item in contents) <= 40 * 1024 * 1024 and (
                    "word/document.xml" in archive.namelist()
                ):
                    return extension
        except (OSError, BadZipFile):
            pass
    if extension == ".txt" and b"\0" not in data:
        try:
            data.decode("utf-8-sig")
        except UnicodeDecodeError:
            pass
        else:
            return extension
    return None


def redact(text, *, personal=True):
    for pattern in INSTRUCTION_BLOCKS:
        text = pattern.sub("\n", text)
    lines = [line for line in text.splitlines() if not DIRECTIVE.search(line)]
    if personal:
        lines = [line for line in lines if not SENSITIVE_LINE.search(line)]
    return URL.sub("[url]", PHONE.sub("[phone]", EMAIL.sub("[email]", "\n".join(lines))))


def _parse_pdf(data):
    with pymupdf.open(stream=data, filetype="pdf") as document:
        if document.needs_pass or len(document) > MAX_PAGES:
            raise InferenceError("document_parse_failed", "Encrypted PDFs and PDFs over 30 pages are unsupported.")
        for index, page in enumerate(document, start=1):
            text = page.get_text(sort=True)
            if len(text.strip()) < 25 and page.get_images():
                bounds = page.rect
                if bounds.width * bounds.height > 2_000_000:
                    raise InferenceError("document_parse_failed", "Scanned PDF page exceeds OCR dimensions.")
                try:
                    layer = page.get_textpage_ocr(language="eng", dpi=150, full=True)
                    text = page.get_text(textpage=layer)
                except (OSError, RuntimeError, ValueError) as exc:
                    raise InferenceError("ocr_unavailable", "Scanned PDF requires Tesseract English OCR data.") from exc
            yield dict(page=index, text=text)


def parse_resume(filename, data):
    extension = upload_type(filename, data)
    try:
        if extension == ".pdf":
            pages = list(_parse_pdf(data))
        elif extension == ".docx":
            doc = Document(io.BytesIO(data))
            lines = [p.text for p in doc.paragraphs]
            for table in doc.tables:
                lines.extend(" | ".join(cell.text for cell in row.cells) for row in table.rows)
            pages = [dict(page=None, text="\n".join(lines))]
        elif extension == ".txt":
            pages = [dict(page=None, text=data.decode("utf-8-sig"))]
        else:
            raise InferenceError("document_parse_failed", "The resume could not be opened as PDF, DOCX or TXT.")
    except (OSError, ValueError, RuntimeError, BadZipFile) as exc:
        raise InferenceError("document_parse_failed", "The resume could not be decoded.") from exc
    if sum(len(page["text"]) for page in pages) > MAX_CHARACTERS:
        raise InferenceError("document_parse_failed", "The resume exceeds the extracted text size limit.")
    if not pages or not any(page["text"].strip() for page in pages):
        raise InferenceError("empty_document", "No extractable resume text was found.")
    name = None
    header = [line.strip() for line in pages[0]["text"].splitlines() if line.strip()][:4]
    for line in header:
        if match := re.fullmatch(r"(?:candidate\s+)?name\s*:\s*(.{1,100})", line, re.I):
            candidate = match[1].strip()
            if re.fullmatch(r"[^\W\d_][^\d\n@:]{0,98}", candidate):
                name = candidate
            break
    if name is None and header:
        words = header[0].split()
        title_word = {"engineer", "developer", "scientist", "analyst", "manager", "designer",
                      "architect", "consultant", "specialist", "resume", "curriculum", "vitae"}
        if (2 <= len(words) <= 4 and all(word.replace("-", "").replace("'", "").replace(".", "").isalpha() for word in words)
                and not title_word.intersection(word.casefold() for word in words)
                and all(word[0].isupper() for word in words)
                and any(EMAIL.search(line) or re.search(
                    r"^(?:skills|profile|professional summary|summary|experience|education)\b", line, re.I,
                ) for line in header[1:])):
            name = header[0]
    for page in pages:
        if name:
            page["text"] = re.sub(re.escape(name), "[candidate]", page["text"], flags=re.I)
        page["text"] = redact(page["text"])
    if not any(page["text"].strip() for page in pages):
        raise InferenceError("empty_document", "No resume text remained after redaction.")
    return ResumeText(pages, name)
