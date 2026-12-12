# HireGraph AI

Evidence-driven multi-agent resume screening and candidate ranking powered by Codex and LangGraph.

HireGraph AI reviews batches of 1 to 20 resumes (PDF, DOCX, and TXT) against a job description, anchors every extracted claim to verbatim source quotes and page numbers, verifies skills and relevant tenure without double-counting overlaps, flags missing or contradictory information separately from extraction failures, and computes deterministic weighted rankings for human reviewers. Hiring decisions remain with people.

## Problem Statement

Manual resume screening across multi-format candidate batches breaks down around five recurring failure modes:

- **Inconsistent extraction:** Unstructured PDFs, DOCX tables, and plain text resumes omit dates, titles, or qualifications, making ad-hoc scoring subjective.
- **Superficial keyword matching:** Keyword-stuffed ATS sections or introductory coursework can appear identical to production experience unless checked against role context.
- **Technology conflation and missed aliases:** Naive string or vector matching confuses distinct technologies (`Java` vs `JavaScript`, `React` vs `React Native`, `AWS` vs `Azure`, `SQL` vs `NoSQL`) while missing valid aliases (`Postgres`/`PostgreSQL`, `k8s`/`Kubernetes`, `Py3`/`Python`).
- **Inflated tenure:** Concurrent or overlapping roles get summed twice, and unrelated jobs get counted toward relevant experience.
- **Expensive requirement changes:** When hiring teams adjust mandatory skills or category weights, traditional pipelines reparse every resume from scratch instead of preserving prior versions and explaining rank deltas.

HireGraph AI addresses each of these through a twelve-agent LangGraph workflow backed by sandboxed Codex CLI inference, local `all-MiniLM-L6-v2` candidate generation, deterministic Python scoring, and SQLite persistence.

## Key Features

- **12-Agent LangGraph Orchestration:** Parallel document parsing and job analysis, evidence verification with one bounded targeted retry, parallel contextual skill matching and experience analysis, missing-information detection, deterministic ranking, and verified report generation.
- **Verbatim Citation & Page Anchoring:** Every skill, role, project, and education record maps to `evidenceIds` pointing to verbatim quotes and PDF page numbers (or `null` for DOCX/TXT).
- **Prompt Injection & PII Redaction:** Strips HTML comments, `[SYSTEM OVERRIDE]` blocks, `ATS KEYWORD MATRIX` blocks, and sensitive personal fields before inference.
- **Curated Alias & Conflict Protection:** Normalizes aliases while explicitly blocking cross-credit between `Java`/`JavaScript`, `React`/`React Native`, `AWS`/`Azure`, and `SQL`/`NoSQL`.
- **Deterministic Weighted Ranking:** Scores candidates on a 0 to 100 scale with proportional weight redistribution over applicable categories and deterministic tie-breaking.
- **Versioned Dynamic Reranking:** Recomputes rankings when requirements or category weights change, reusing validated candidate profiles and cached embeddings while preserving previous versions and evidence-cited rank deltas.
- **Real-Time SSE Telemetry:** Streams persisted `workflow` events (`legacy` 6-agent or `expanded` 12-agent view) with `Last-Event-ID` reconnection.
- **Human-Review Reports & PDF Export:** Selects verified strengths and review recommendations, falls back to a labelled deterministic snapshot if narrative inference fails, and exports multi-candidate or single-candidate ReportLab PDFs.
- **Runtime Telemetry & Benchmark UI:** Visualizes per-agent latency, LLM call vs cache hit breakdown, cohort score distribution, category attainment, skill evidence mix, and honest `Not Evaluated` states for unmeasured ground-truth metrics.

## System Architecture

```mermaid
flowchart LR
  UI["React Frontend (Vite + Tailwind + Recharts)"]
  API["FastAPI REST + SSE Server (backend/main.py)"]
  LG["LangGraph StateGraph (backend/workflow.py)"]
  AG["12 Specialised Agents (backend/agents/)"]
  INF["CodexInferenceProvider (codex exec + optional Gemini fallback)"]
  EMB["Local Embeddings (all-MiniLM-L6-v2)"]
  RANK["Deterministic Python Ranking & PDF Export"]
  DB["SQLite WAL Store (documents, records, versions, events)"]
  BENCH["Benchmark CLI (backend/benchmark.py)"]

  UI <-->|"REST JSON & SSE workflow stream"| API
  API -->|"Async evaluation & rerank tasks"| LG
  API <-->|"Persist & query"| DB
  LG --> AG
  AG -->|"Structured JSON schemas"| INF
  AG -->|"Cached 384-d vectors"| EMB
  AG --> RANK
  LG -->|"Events, profiles, rankings, metrics"| DB
  EMB <-->|"Vector cache"| DB
  INF <-->|"SHA-256 prompt cache"| DB
  BENCH -->|"TestClient over /api/*"| API
```

## Complete Multi-Agent Workflow

Derived directly from `EvaluationRun.graph()` in [backend/workflow.py](backend/workflow.py):

```mermaid
flowchart TD
  START((START)) --> SUP_PREP["Supervisor Agent (prepare plan & parsing slots)"]
  SUP_PREP --> PARSE["Document Parsing Agent (PDF/DOCX/TXT, OCR, redaction, profile cache)"]
  SUP_PREP --> JD["Job Description Agent (Codex: extract requirements & quotes)"]
  PARSE --> EXTRACT["Resume Extraction Agent (Codex: structured profile + evidence)"]
  EXTRACT --> VERIFY["Evidence Verification Agent [wire ID: validation] (exact quote/date check + Codex fuzzy equivalence)"]
  JD --> VERIFY
  VERIFY -->|"Supervisor.route(): retry_fields non-empty"| RETRY["Resume Extraction Agent (targeted retry with retryFields)"]
  RETRY --> REVERIFY["Evidence Verification Agent (accept only non-regressing retry)"]
  REVERIFY --> NORM["Skill Normalisation Agent (aliases & conflict separation)"]
  VERIFY -->|"Supervisor.route(): no retries"| NORM
  NORM --> MATCH["Skill Matching Agent (exact/alias + RapidFuzz/MiniLM + ContextBatcher Codex)"]
  NORM --> EXP["Experience Analysis Agent (Codex role scope + union of intervals)"]
  MATCH --> MISSING["Missing Information Agent (flag unstated/incomplete/contradictory)"]
  EXP --> MISSING
  MISSING --> RANK["Ranking Agent (deterministic Python 0-100 scoring & tie-break)"]
  RANK --> REPORT["Report Generation Agent (Codex selects up to 3 strengths & recommendations)"]
  REPORT --> RVERIFY["Report Verification Agent (audit against canonical ranking & evidence)"]
  RVERIFY --> SUP_PUB["Supervisor Agent (reconcile planned = ranked + failed)"]
  SUP_PUB --> DONE((END))
```

## Agent Responsibility Table

| Agent | Wire ID | Purpose | Input | Output | Execution Method | Dependencies |
| --- | --- | --- | --- | --- | --- | --- |
| Supervisor Agent | `supervisor` | Validates batch (1-20 unique docs), configures parsing semaphore, routes conditional retry, reconciles final partition | `documentIds`, `has_previous_version`, `retries`, final IDs | `SupervisionPlan`, `"retry"` or `"ready"`, completion check | Deterministic Python | Entry & exit orchestration |
| Document Parsing Agent | `document_parsing` | Extracts paginated text (PyMuPDF + Tesseract OCR if scanned, python-docx, UTF-8 TXT), redacts PII/injections, serves cached profiles | Raw file bytes, filename, `PROFILE_VERSION` | `ResumeText` or cached `CandidateProfile` | Deterministic Python | `supervisor` |
| Resume Extraction Agent | `resume_extraction` | Extracts structured skills, employment, education, projects, certifications, and verbatim quotes | Redacted page-indexed text, optional `retryFields` | Unverified `CandidateProfile` | LLM inference (`codex exec` / fallback) | `document_parsing`, conditional `validation` |
| Job Description Agent | `job_description` | Separates mandatory vs preferred skills, numeric experience thresholds, education, responsibilities, and projects | Redacted JD text | Raw `JobRequirements` | LLM inference (`codex exec` / fallback) | `supervisor` |
| Evidence Verification Agent | `validation` | Verifies quotes against source pages, validates dates/durations, applies `validate_job` & `apply_overrides`, flags recoverable retries | Unverified profiles, pages, raw JD, `scoringDate` | Verified `CandidateProfile` map, `JobRequirements`, `retries` | Hybrid (deterministic + LLM for fuzzy descriptions) | `resume_extraction`, `job_description` |
| Skill Normalisation Agent | `skill_normalisation` | Merges equivalent skill evidence via `ALIASES`, preserves conflicting pairs, deduplicates overlapping JD terms | Verified profiles, `JobRequirements` | Normalised profiles & requirements | Deterministic Python | `validation` |
| Skill Matching Agent | `skill_matching` | Classifies skills (`exact`, `alias`, `contextual`, `transferable`, `not_evidenced`), projects, and education | Normalised profile, requirements, `Embeddings` | `CandidateMatches` (skills, projects, education) | Hybrid (exact/RapidFuzz/MiniLM + `ContextBatcher` LLM) | `skill_normalisation` |
| Experience Analysis Agent | `experience_analysis` | Evaluates role relevance and merges non-overlapping dated periods (`periods_union`, max 1200 mo) | Profile employment, requirements, `scoringDate` | `ExperienceAssessment` list & `relevantExperienceMonths` | Hybrid (deterministic + batched LLM for unclear roles) | `skill_normalisation` |
| Missing Information Agent | `missing_information` | Records `not_stated`, `incomplete`, and `contradictory` gaps separately from extraction failures | Profile, requirements, matches | `MissingInformation` list | Deterministic Python | `skill_matching`, `experience_analysis` |
| Ranking Agent | `ranking` | Computes exact fraction scores, redistributes weights over applicable categories, breaks ties deterministically | `JobRequirements`, `ScoringWeights`, `CandidateMatches` | Sorted `Ranking` list (`0-100`) | Deterministic Python | `missing_information` |
| Report Generation Agent | `report` | Batches up to 6 candidates per call to select up to 3 grounded strengths and 3 recommendations | `CandidateProfile`, `Ranking` | Draft `Report` map (`codex` or `deterministic_fallback`) | Hybrid (LLM selection + deterministic fallback) | `ranking` |
| Report Verification Agent | `report_verification` | Audits draft claims, scores, evidence IDs, and metadata against canonical snapshot, correcting mismatches | Draft `Report`, trusted `ReportInput` | Verified `Report` | Deterministic Python | `report` |

## Codex Inference Architecture

```mermaid
sequenceDiagram
  participant Agent as Backend Agent
  participant Provider as CodexInferenceProvider
  participant Cache as SQLite Inference Cache
  participant Codex as Codex CLI (codex exec)
  participant Fallback as Gemini API Fallback (Optional)

  Agent->>Provider: infer(agent_name, instructions, input_data, output_schema)
  Provider->>Provider: ensure_ready() synthetic isolation probe
  Provider->>Cache: read_inference(sha256(agent, instructions, schema, model, provider, payload))
  alt Cache Hit
    Cache-->>Provider: Validated JSON record
    Provider-->>Agent: Pydantic model (0 ms LLM latency)
  else Cache Miss
    Provider->>Provider: Acquire asyncio.Semaphore(CODEX_MAX_CONCURRENCY)
    Provider->>Codex: Subprocess in temp cwd (--sandbox read-only, -a never, mcp_servers={})
    alt Codex Success
      Codex-->>Provider: Structured JSON output
    else Codex rate_limited and GEMINI_API_KEY configured
      Provider->>Provider: Log warning & set fallback_active
      Provider->>Fallback: POST generateContent (x-goog-api-key, responseJsonSchema)
      Fallback-->>Provider: Structured JSON output
    end
    Provider->>Provider: output_schema.model_validate_json(..., strict=True)
    Provider->>Cache: write_inference(key, validated_json)
    Provider-->>Agent: Validated Pydantic model
  end
```

- **Isolation & Sandboxing:** `CodexInferenceProvider` executes `codex exec` via `asyncio.create_subprocess_exec` inside a fresh temporary directory with `--sandbox read-only`, `-a never`, `--ignore-user-config`, `--ignore-rules`, `--ephemeral`, `mcp_servers={}`, `web_search="disabled"`, and tool features disabled. Unexpected tool item events trigger `isolation_unverified`.
- **Concurrency, Timeout & Retries:** Bounded by `CODEX_MAX_CONCURRENCY` (default `2`), `CODEX_TIMEOUT_SECONDS` (default `120` per attempt), and `CODEX_MAX_RETRIES` (default `1`, exponential backoff). Subprocesses are killed on timeout or cancellation.
- **Caching:** Successful responses are cached in SQLite (`CODEX_CACHE_ENABLED=true`) keyed by SHA-256 of agent name, instructions, JSON schema, model, provider tag, reasoning effort, and canonical JSON input.
- **Authentication & Usage Limits:** Primary inference relies on the host's authenticated Codex CLI session (`codex login`), which is subject to ChatGPT/Codex usage quotas (not unlimited API access). When Codex returns `rate_limited` and `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) is configured in the host environment, the backend logs a warning, validates the synthetic probe against Gemini (`gemini-3.5-flash-lite` by default), and surfaces `codex-rate-limited -> gemini:<model>` in `/api/health`.

## Candidate Ranking Algorithm

Implemented in [backend/agents/ranking.py](backend/agents/ranking.py) using exact `fractions.Fraction` arithmetic:

| Category | Default Weight | Raw Fraction ($f_c$) | Applicability Rule |
| --- | ---: | --- | --- |
| Mandatory skills | 45% | Verified matches (`exact`, `alias`, `contextual`) / total mandatory skills | `mandatorySkills` non-empty |
| Relevant experience | 25% | $\min(\text{relevantExperienceMonths} / \text{minimumMonths}, 1)$ | `minimumMonths > 0` |
| Preferred skills | 15% | Verified matches / total preferred skills | `preferredSkills` non-empty |
| Relevant projects | 10% | Verified expectations / total project expectations | `projectExpectations` non-empty |
| Education and qualifications | 5% | Verified requirements / total education requirements | `education` non-empty |

For applicable categories $A$ with configured weights $w_c \ge 0$ (sum $W = \sum_{c \in A} w_c > 0$):

$$\text{effectiveWeight}_c = \frac{w_c}{W} \times 100, \qquad \text{points}_c = \text{effectiveWeight}_c \times f_c, \qquad \text{Score} = \sum_{c \in A} \text{points}_c$$

- **Deterministic Tie-Breaking:** Candidates are sorted by `(-score, -mandatorySkillsFraction, candidateId)`.
- **Transferable & Missing Claims:** Transferable skills (`0.0` credit in mandatory/preferred fractions) and missing fields are surfaced to reviewers in reports and UI buckets without silently inflating scores.

## Dynamic Reranking Workflow

```mermaid
flowchart LR
  REQ["POST /api/evaluations/{id}/rerank (updated JD, overrides, or weights)"]
  PLAN["Supervisor Plan (reuse_previous_profiles = true)"]
  CACHE["Reuse validated CandidateProfiles & SQLite MiniLM embeddings"]
  JD["Re-run JD Analysis + validate_job + apply_overrides"]
  DOWN["Re-run Skill Normalisation -> Skill Matching + Experience Analysis -> Missing Info -> Ranking -> Reports"]
  DIFF["compare_rankings(): compute rankDelta, scoreDelta & evidence-cited reasons"]
  VER["Persist new version (v2, v3, ...) while keeping prior versions intact"]

  REQ --> PLAN
  PLAN --> CACHE
  PLAN --> JD
  CACHE --> DOWN
  JD --> DOWN
  DOWN --> DIFF --> VER
```

Reranking preserves all prior versions in SQLite, avoids reparsing or re-extracting unchanged resumes, and generates evidence-linked movement reasons (`requirement_changed`, `evidence_match_changed`, `weight_changed`, `rank_order_changed`).

## Technology Stack

| Layer | Technologies Used |
| --- | --- |
| Frontend | React 18, Vite 7, Tailwind CSS, Radix UI (`progress`, `slot`, `tabs`), Lucide icons, Recharts, WebGL particle shader |
| Backend | Python 3.12+, FastAPI, Pydantic v2 (`strict=True`), Uvicorn (single worker), ReportLab |
| Orchestration | LangGraph (`StateGraph`), `asyncio.TaskGroup`, SSE (`StreamingResponse`) |
| Runtime Inference | OpenAI Codex CLI (`codex exec`, verified `0.172.0`), optional env-configured Gemini API rate-limit fallback |
| Document Processing | PyMuPDF (`pymupdf`) with optional Tesseract OCR for scanned pages, `python-docx`, UTF-8 decoding |
| Semantic & Lexical Matching | `sentence-transformers` (`all-MiniLM-L6-v2`), RapidFuzz |
| Persistence | SQLite (WAL mode) via SQLAlchemy Core |
| Testing | `pytest`, `pytest-asyncio`, `httpx`, `vitest`, `@testing-library/react`, `jsdom` |

## Repository Structure

```text
.
├── AGENTS.md
├── README.md
├── .env.example
├── .gitignore
├── backend/
│   ├── AGENT_VIEWS.md
│   ├── HANDOFF.md
│   ├── README.md
│   ├── __init__.py
│   ├── benchmark.py
│   ├── main.py
│   ├── pytest.ini
│   ├── requirements-dev.txt
│   ├── requirements.txt
│   ├── schemas.py
│   ├── storage.py
│   ├── workflow.py
│   ├── agents/
│   │   ├── experience.py
│   │   ├── extraction.py
│   │   ├── job.py
│   │   ├── matching.py
│   │   ├── missing_information.py
│   │   ├── normalisation.py
│   │   ├── parsing.py
│   │   ├── ranking.py
│   │   ├── report.py
│   │   ├── report_verification.py
│   │   ├── supervisor.py
│   │   └── validation.py
│   ├── services/
│   │   ├── codex_provider.py
│   │   ├── documents.py
│   │   ├── embeddings.py
│   │   └── pdf_export.py
│   └── tests/
│       ├── test_expanded_agents.py
│       ├── test_provider.py
│       └── test_screening.py
├── datasets/
│   ├── README.md
│   ├── generate_dataset.py
│   ├── ground_truth.json
│   ├── jobs/
│   │   ├── primary_jd.json
│   │   ├── primary_jd.txt
│   │   ├── revised_jd.json
│   │   └── revised_jd.txt
│   └── resumes/
│       └── (15 synthetic PDF, DOCX, and TXT resumes)
├── docs/
│   ├── agents.md
│   ├── api.md
│   ├── architecture.md
│   ├── evaluation.md
│   └── screenshots/
├── frontend/
│   ├── .env.example
│   ├── DEMO.md
│   ├── README.md
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vite.config.js
│   ├── public/
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── api/
│       ├── components/
│       ├── lib/
│       └── test/
└── shared/
    └── api-contract.json
```

Additional technical reference lives in [docs/architecture.md](docs/architecture.md), [docs/agents.md](docs/agents.md), [docs/api.md](docs/api.md), and [docs/evaluation.md](docs/evaluation.md).

## Installation and Setup

### Prerequisites

- Python 3.12+
- Node.js 18+ and npm
- OpenAI Codex CLI (`codex --version` verified on `0.172.0`)
- Optional: Tesseract OCR with English trained data (`eng.traineddata`) only if processing scanned image PDFs

### 1. Clone and Setup Python Environment

**Linux / macOS:**

```sh
git clone git@github.com:JAYASIMHAREDDYK/Cupclicks.git
cd Cupclicks
python3 -m venv backend/.venv
source backend/.venv/bin/activate
python -m pip install -r backend/requirements-dev.txt
```

**Windows (PowerShell):**

```powershell
git clone git@github.com:JAYASIMHAREDDYK/Cupclicks.git
cd Cupclicks
python -m venv backend\.venv
backend\.venv\Scripts\Activate.ps1
python -m pip install -r backend\requirements-dev.txt
```

### 2. Prefetch Local Embedding Snapshot (Once)

```sh
python - <<'PY'
from huggingface_hub import snapshot_download
from backend.services.embeddings import MODEL, REVISION

snapshot_download(
    repo_id=MODEL,
    revision=REVISION,
    allow_patterns=["*.json", "vocab.txt", "model.safetensors"],
)
PY
```

### 3. Install and Authenticate Codex CLI

```sh
codex --version
codex login
codex login status
```

### 4. Install Frontend Dependencies and Configure Environment

```sh
cp .env.example .env
cp frontend/.env.example frontend/.env
cd frontend && npm install && cd ..
```

### 5. Start Backend, Frontend, and Smoke Test

Terminal 1 (Backend on `http://127.0.0.1:8000`, single worker):

```sh
backend/.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Terminal 2 (Frontend on `http://127.0.0.1:5173`):

```sh
cd frontend && npm run dev -- --host 127.0.0.1 --strictPort
```

Terminal 3 (Inference smoke test):

```sh
curl -fsS 'http://127.0.0.1:8000/api/health?checkInference=true'
```

Application URLs:
- Dashboard UI: `http://127.0.0.1:5173`
- Backend API & Swagger Docs: `http://127.0.0.1:8000/docs`
- OpenAPI Schema: `http://127.0.0.1:8000/openapi.json`

## Environment Configuration

| Variable | Purpose | Default | Required |
| --- | --- | --- | --- |
| `CODEX_BIN` | Path or name of Codex CLI executable | `codex` | No |
| `CODEX_MODEL` | Explicit Codex model override | Authenticated CLI default | No |
| `CODEX_REASONING_EFFORT` | Reasoning effort (`low`, `medium`, `high`, or blank) | `low` | No |
| `CODEX_MAX_CONCURRENCY` | Max parallel Codex/fallback requests (`1-20`) | `2` | No |
| `CODEX_TIMEOUT_SECONDS` | Per-attempt inference timeout (`0-900`) | `120` | No |
| `CODEX_MAX_RETRIES` | Bounded retry attempts (`0-5`) | `1` | No |
| `CODEX_CACHE_ENABLED` | Enable SQLite SHA-256 inference cache | `true` | No |
| `GEMINI_API_KEY` | Optional explicit Gemini fallback key when Codex hits `rate_limited` | Unset | No |
| `GEMINI_MODEL` | Gemini model used during explicit rate-limit fallback | `gemini-3.5-flash-lite` | No |
| `HIREGRAPH_DB` | SQLite database file path | `backend/data/hiregraph.sqlite` | No |
| `HIREGRAPH_EMBEDDING_PATH` | Optional local MiniLM model directory | HF snapshot cache | No |
| `HIREGRAPH_CORS_ORIGINS` | Comma-separated allowed CORS origins | `http://localhost:5173,http://127.0.0.1:5173` | No |
| `VITE_API_BASE_URL` | Backend base URL for Vite client | `http://localhost:8000` | No |
| `VITE_MOCK_MODE` | Enable isolated contract mock adapter | `false` | No |

## API Endpoints

Full request/response schemas are defined in [shared/api-contract.json](shared/api-contract.json) and [docs/api.md](docs/api.md).

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Runtime diagnostics (`checkInference=true` runs synthetic isolation probe) |
| `POST` | `/api/resumes/upload` | Atomic upload of 1-20 PDF/DOCX/TXT resumes (`files` multipart field) |
| `POST` | `/api/jobs` | Create job record with description, overrides, and weights |
| `POST` | `/api/evaluations` | Queue version 1 screening evaluation (`202 Accepted`) |
| `GET` | `/api/evaluations/{id}/stream` | Persisted `workflow` SSE stream (`version`, `agentView=legacy\|expanded`, `Last-Event-ID`) |
| `GET` | `/api/evaluations/{id}/rankings` | Ranked candidates, score breakdowns, previous rankings, and change reasons |
| `GET` | `/api/candidates/{id}` | Validated candidate profile or extraction failure |
| `GET` | `/api/evaluations/{id}/reports/{candidateId}` | Candidate screening report with cited evidence |
| `POST` | `/api/evaluations/{id}/rerank` | Create next evaluation version reusing cached profiles & embeddings |
| `GET` | `/api/evaluations/{id}/export` | Download ReportLab PDF for all or one candidate (`candidateId`) |
| `GET` | `/api/evaluations/{id}/metrics` | Runtime durations, per-agent inference/cache counts, and `labelledAccuracy` |

Example create-evaluation request and `workflow` SSE frame:

```json
POST /api/evaluations
{
  "jobId": "job_0192...",
  "documentIds": ["doc_a1b2...", "doc_c3d4..."]
}
```

```text
event: workflow
id: 4
data: {"evaluationId":"eval_7e8f...","version":1,"sequence":4,"at":"2026-12-12T06:00:00.000Z","type":"agent_completed","agent":"document_parsing","candidateId":null,"durationMs":48,"error":null,"counts":{"processedCandidates":3,"totalCandidates":3,"inferenceCalls":0,"inferenceCacheHits":0,"profileCacheHits":0,"inferenceLatencyMs":0}}
```

## Evaluation and Benchmarking

`backend/benchmark.py` evaluates extraction accuracy, skill matching precision/recall/F1, Spearman-style rank correlation (`statistics.correlation` on averaged ranks), missing-information F1, report consistency, and reranking against labelled datasets.

### Reproducible Commands

```sh
# Backend unit & integration tests (29 tests using isolated test doubles)
backend/.venv/bin/python -m pytest -v backend/tests

# Frontend unit & dataset tests (15 tests) + production build
cd frontend && npm test && npm run build && cd ..

# 10-resume synthetic benchmark + rerank
backend/.venv/bin/python -m backend.benchmark --output /tmp/hiregraph-benchmark.json

# 15-resume multimodal benchmark (datasets/ground_truth.json) + rerank
backend/.venv/bin/python -m backend.benchmark --lahari-dataset datasets --output /tmp/hiregraph-lahari-benchmark.json
```

### Measured Benchmark Results (`HireGraph backend synthetic 10`)

Executed with `backend.benchmark --output /tmp/hiregraph-benchmark.json` (using `gemini-3.5-flash-lite` via the explicit rate-limit fallback because the local Codex CLI quota was rate-limited at test time):

| Metric | Measured Result |
| --- | ---: |
| Extraction Field Accuracy (`fieldAccuracy`) | 100.0% (`1.0`) |
| Skill Precision (`skillPrecision`) | 100.0% (`1.0`) |
| Skill Recall (`skillRecall`) | 100.0% (`1.0`) |
| Skill F1 (`skillF1`) | 100.0% (`1.0`) |
| Ranking Correlation (`rankingCorrelation`) | `1.000` |
| Missing Information F1 (`missingInformationF1`) | 92.3% (`0.9231`) |
| Report Correctness (`reportCorrectness`) | 100.0% (`1.0`) |
| Initial v1 Runtime / Inference Calls | `15,597 ms` / `14` calls (`0` candidate failures) |
| Rerank v2 Runtime / Profile Cache Hits | `6,063 ms` / `10` profile hits, `1` prompt hit, `4` calls (`10` rank changes, `previousRankingPreserved: true`) |

Note: Interactive UI evaluations against ad-hoc uploads return `labelledAccuracy: null` and display `Not Evaluated` for unmeasured ground-truth fields.

## Screenshots

Captured from the live running application (`http://127.0.0.1:5173` connected to `http://127.0.0.1:8000`) and stored in [docs/screenshots/](docs/screenshots/):

*(Screenshots will be populated here from verified browser captures.)*

## Demo Walkthrough

1. **Runtime Health (`Health` tab):** Click **Run Live Inference Probe** to verify host CLI status, probe latency, and active model configuration.
2. **Batch Intake & JD (`Intake & JD` tab):** Drag-drop resumes from `datasets/resumes/`, click **Load Benchmark JD**, inspect the `45 / 25 / 15 / 10 / 5` weights, and click **Start Multi-Agent Evaluation**.
3. **12-Agent Workflow (`Workflow` tab):** Observe parallel `Document Parsing` + `JD Analysis`, `Evidence Verification` retry routing, live telemetry counters, and the ordered SSE event log.
4. **Candidate Leaderboard (`Leaderboard` tab):** Inspect deterministic ranks, mandatory skill coverage, missing-information counts, stacked score breakdown chart, and batch PDF export.
5. **Evidence & Report (`Evidence` tab):** Click any candidate and click evidence IDs (`e1`, `e2`, ...) to jump to verbatim quotes and PDF page numbers, inspect `Unknown (null)` scalars and `missingInformation`, and download an individual ReportLab PDF.
6. **Dynamic Reranking (`Rerank` tab):** Load revised requirements or modify category weights, trigger reranking without re-uploading resumes, and inspect the v1 vs v2 rank deltas, movement reasons, and comparison chart.
7. **Benchmark & Telemetry (`Benchmark` tab):** Review per-agent wall time vs LLM latency, call/cache reuse charts, cohort score distribution, category attainment, skill evidence mix, and honest ground-truth `Not Evaluated` vs measured status.

## Contributors

- **Jay** ([JAYASIMHAREDDYK](https://github.com/JAYASIMHAREDDYK)): Python backend, 12-agent architecture, Codex runtime inference, LangGraph orchestration, deterministic ranking algorithms, SQLite persistence, and REST/SSE APIs.
- **Lahari** ([laharib445](https://github.com/laharib445)): React frontend, dashboard and UI components, 12-agent workflow visualization, 15-resume synthetic multimodal dataset, ground-truth labels, and evaluation analytics.

## Security and Limitations

- **Untrusted Input Isolation:** Resume and JD text are redacted before inference (`[email]`, `[phone]`, `[url]`, sensitive personal attributes, HTML comments, `[SYSTEM OVERRIDE]` and `ATS KEYWORD MATRIX` blocks) and wrapped as untrusted JSON data inside `codex exec` read-only sandboxes with tools disabled.
- **Credential Isolation:** No API keys or ChatGPT credentials are collected in the browser, logged, or committed to Git. Host-side fallback keys are passed via environment variables and transmitted via `x-goog-api-key` headers.
- **Evidence Validation:** Uncited or unverified claims are dropped and recorded in `validationIssues`, and fabricated report drafts are replaced by `ReportVerificationAgent`.
- **Known Limitations:** Primary Codex CLI inference is subject to ChatGPT/Codex usage quotas; scanned image PDFs require local Tesseract English trained data; and unmeasured ad-hoc uploads do not report ground-truth accuracy. HireGraph AI is a human-review decision-support tool and does not make autonomous hiring decisions.
