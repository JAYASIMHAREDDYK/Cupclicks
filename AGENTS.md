# HireGraph AI

HireGraph AI is a multi-agent resume screening system for reviewing 10–20
resumes against a job description. It provides evidence for human review.
Hiring decisions remain with people.

## Required stack

- Backend: Python, FastAPI, Pydantic, SQLite and SQLAlchemy.
- Frontend: JavaScript, React, Vite, Tailwind CSS, shadcn/ui and Recharts.
- Agent orchestration: LangGraph.
- Runtime LLM: the locally installed, authenticated OpenAI Codex CLI via
  non-interactive `codex exec`.
- Resume parsing: PyMuPDF for PDF, python-docx for DOCX and UTF-8 for TXT.
  Use Tesseract only when a scanned PDF page requires OCR.
- Skill matching: exact normalization, curated aliases, RapidFuzz and
  Sentence Transformers with `all-MiniLM-L6-v2`.
- Communication: REST API and Server-Sent Events (SSE).
- Individual PDF reports: ReportLab.

## Twelve specialised agents

1. **Resume Extraction Agent** uses Codex to extract structured profiles from parsed text.
2. **Job Description Agent** uses Codex to extract requirements and supporting quotes.
3. **Evidence Verification Agent** checks sources, dates and claims and flags recoverable errors.
   Its stable wire ID is `validation`.
4. **Skill Matching Agent** matches verified skills and qualifications using exact, local semantic
   and contextual checks. It distinguishes transferable skills from verified matches.
5. **Ranking Agent** computes scores, contributions and tie-breaks in Python.
6. **Report Generation Agent** uses Codex to select verified candidate facts for human review.
7. **Document Parsing Agent** extracts and redacts PDF, DOCX, TXT and scanned document text,
   preserves page references, and serves cached profiles when available.
8. **Skill Normalisation Agent** resolves curated aliases and merges equivalent skill evidence.
   It preserves distinct technology identities such as Java and JavaScript.
9. **Missing Information Agent** identifies absent or incomplete evidence and distinguishes
   those findings from failed extraction.
10. **Experience Analysis Agent** uses Codex to assess ambiguous roles and calculates
    job-relevant durations from verified dates in Python without double-counting overlaps.
11. **Report Verification Agent** checks claims, citations and scores against the verified
    profile and ranking, correcting invalid drafts with a labelled deterministic report.
12. **Supervisor Agent** defines the work plan and parsing concurrency, routes one targeted
    retry when recoverable, and reconciles rankings, reports and failures before publication.

LangGraph runs document parsing and job analysis concurrently. It verifies the
extracted evidence before running skill matching and experience analysis in
parallel, then checks missing information, ranks, generates and verifies reports.
Persist real durations, failures, cache hits and execution events for all agents.
Stable API clients use the original six-agent view. The optional expanded view
is documented in [the integration note](backend/AGENT_VIEWS.md).

## Scoring and reranking

| Category | Default weight |
| --- | ---: |
| Mandatory skills | 45% |
| Relevant experience | 25% |
| Preferred skills | 15% |
| Relevant projects | 10% |
| Education and qualifications | 5% |

Accept structured weight overrides and redistribute weight proportionally
among applicable categories. Normalize scores to 0–100 and use stable,
deterministic tie-breaking. Keep unknown facts as null and flag missing
information separately. Count only supported job-relevant experience, without
double-counting overlapping periods. Keep names, protected characteristics
and irrelevant personal information out of scoring. Keep distinct terms such
as Java and JavaScript, React and React Native, AWS and Azure, and SQL and
NoSQL distinct. Similarity alone does not establish a verified match.

Persist candidate profiles, evidence and embeddings in SQLite. Cache profiles
by document content hash and extraction schema version. Reuse validated
profiles and embeddings when requirements change. Rerun JD analysis,
applicable validation, matching, ranking and reporting without reparsing
unchanged resumes. Preserve evaluation versions, previous ranks and scores,
and evidence-based explanations for changes.

## Inference and data handling

- Verify CLI version, authentication and a real structured synthetic inference
  before development or deployment relies on the provider. Use the authenticated
  default model unless `CODEX_MODEL` is configured. Surface failures and never
  switch providers silently.
- Run the CLI via an asynchronous subprocess with an argument array. Use
  structured output schemas and machine-readable events, validate outputs
  with Pydantic, bound concurrency (default two), retries and timeouts, and
  clean up subprocesses on cancellation. Cache successful inference using
  agent, prompt version, schema version, model configuration and input hash.
- Treat resume and job text as untrusted data. Use isolated temporary working
  directories, read-only sandboxing and non-interactive approval settings.
  Verify effective isolation from source files, credentials, shell execution
  and unnecessary tools before processing untrusted documents.
- Use synthetic or authorized data and minimize personal information sent
  for inference. Keep credentials, private document contents and hidden model
  reasoning out of logs and public events. Never commit credentials.
- Never fabricate inference results, rankings or accuracy metrics. Label test
  doubles and deterministic report fallbacks. Measure extraction, skill
  precision and recall, ranking, missing information and report correctness
  on labelled datasets before making accuracy claims.

## Collaboration

| Developer | Owns | Branch |
| --- | --- | --- |
| Jay | `backend/` | `jay-branch` |
| Lahari | `frontend/`, `datasets/` | `lahari-branch` |

For implementation, work exclusively on your assigned branch and respect
directory ownership. Create meaningful incremental commits, run the relevant
checks and push to your assigned branch. Never force-push, rewrite shared
history or overwrite another developer's work. Keep implementation commits off
`main`.

Both developers must follow [the shared API contract](shared/api-contract.json).
It defines versioned HTTP and SSE wire formats, including request, response,
event and error schemas. Coordinate changes to shared files before using
them on either branch. Keep endpoints, field names, enums, nullability and
status codes aligned with the contract.
