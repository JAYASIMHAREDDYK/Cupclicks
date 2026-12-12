# HireGraph AI backend handoff

This file is the continuation brief for another IDE. The backend is implemented on
`jay-branch` in [Cupclicks](https://github.com/JAYASIMHAREDDYK/Cupclicks).
The product and API rules are in [AGENTS.md](../AGENTS.md) and
[shared/api-contract.json](../shared/api-contract.json).
[Backend setup and API usage](README.md) has the full runbook.

## Start here

1. Open the existing repository, or clone it with
   `git clone --branch jay-branch git@github.com:JAYASIMHAREDDYK/Cupclicks.git`.
   Run `git fetch origin`, `git switch jay-branch` and `git status --short --branch`.
   If behind the remote with no local work, use `git merge --ff-only origin/jay-branch`.
2. Read the immutable API contract. Jay owns `backend/`. Lahari owns
   `frontend/` and `datasets/` on `lahari-branch`. Use a separate checkout
   or a temporary archive when reading Lahari's work. Coordinate shared contract
   changes. Push only incremental commits to the assigned branch.
3. Start the backend using the commands below. Verify live health before sending
   resumes. Use only synthetic or authorized resumes.

```sh
# Run from the repository root.
python -m venv backend/.venv
source backend/.venv/bin/activate
# Optional on a CPU-only machine. Install the CPU build before requirements.
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r backend/requirements-dev.txt
codex --version
codex login status
python -m pytest -q backend/tests
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In a second terminal:

```sh
curl -fsS 'http://127.0.0.1:8000/api/health?checkInference=true'
```

A successful live probe returns `status: ok`, `authenticated: true` and
`inference: passed`. The verified CLI is 0.172.0. If signed out, use the
official `codex login` flow. Leave `CODEX_MODEL` unset to use the authenticated
CLI default. No OpenAI API key is required. Environment defaults are two
concurrent Codex subprocesses, 120 seconds per attempt and one retry.
Use one Uvicorn worker for the persistent evaluation queue.

MiniLM is `sentence-transformers/all-MiniLM-L6-v2`. Its weight file is
90.9 MB. On Jay's current machine the pinned snapshot was loaded successfully
from the standard Hugging Face cache. For a different machine, follow the
model prefetch command in [README.md](README.md), or set
`HIREGRAPH_EMBEDDING_PATH` to a trusted local copy of the pinned snapshot.
For scanned PDFs, provide Tesseract English trained data and set
`TESSDATA_PREFIX` if PyMuPDF cannot find it. Regular PDF, DOCX and TXT
parsing do not need OCR.

For frontend integration, use Lahari's checkout and its README. Set
`VITE_API_BASE_URL=http://localhost:8000` and `VITE_MOCK_MODE=false` for the
real API. The backend already permits the default localhost Vite origins
and serves the shared OpenAPI JSON at `/openapi.json`.

## Implementation map

| Path | Purpose |
| --- | --- |
| `backend/main.py` | 11 REST operations, CORS, errors, SSE replay and PDF export |
| `backend/workflow.py` | Typed LangGraph pipeline, conditional extraction retry, events, metrics and version snapshots |
| `backend/services/codex_provider.py` | Authenticated subprocess integration, strict responses, isolation probe, timeouts, retries, cache and telemetry |
| `backend/agents/` | Twelve specialized agents. See [agent views](AGENT_VIEWS.md). Python computes scores and stable ranks. |
| `backend/storage.py` | SQLAlchemy SQLite, document and profile persistence, versions, events and embedding/inference caches |
| `backend/benchmark.py` | Real-inference synthetic and Lahari benchmark runner |
| `backend/tests/` | Unit and contract integration checks with labelled test doubles where needed |

Upload resumes, create a job, then create an evaluation with the returned job
and document IDs. Use the returned evaluation ID and version to subscribe to SSE.
Rankings and reports are available once that version finishes. An evaluation's
candidate ID equals its document ID. For reranking, send `baseVersion` plus a
new description, requirements or weights. Pin versions when reading previous
rankings and reports. A contextual matching failure is recorded while verified
matches remain available. A report can use an explicitly labelled deterministic
fallback. A failed extraction is isolated to its candidate.

## Verified results and limits

- 22 automated tests passed before the twelve-agent upgrade. Live Uvicorn, the published
  contract, authenticated structured Codex inference, scanned PDF OCR, local
  MiniLM encoding and SQLite vector caching were checked.
- The first 10-resume live run extracted all 10 profiles and ranked 8 because
  two contextual inference calls failed. Its rerank ranked all 10, hit all 10
  profile caches, and preserved version one. The subsequent fallback fix has
  regression coverage for retaining verified matches after a context failure.
- A full live run on Lahari's v1.0.0 dataset ranked all 15 candidates. The
  first evaluation took 514.9 seconds and made 42 real Codex subprocess calls.
  The rerank took 84.0 seconds, changed 11 ranks, made seven calls, reused all
  15 profiles and preserved the previous ranking.
- That Lahari run, before the final JD name normalization and extraction retry
  tuning, measured 86.1% verified-skill precision, 40.8% recall, 55.4% F1,
  0.891 ranking correlation, 85.7% missing-information F1, and 13.3% strict
  report correctness. The report metric requires an exact verified-skill
  set against the labels as well as snapshot and evidence consistency.
  Exact field agreement was 51.6%. The scorer was treating uppercase resume
  headers as different names. The current benchmark compares names ignoring
  casing and whitespace. Compare benchmark implementations when reading old
  numbers. These are measurements on synthetic fixtures.
- The JD validator previously discarded some supported names when an extracted
  label included a task, such as PostgreSQL data modeling or REST API
  development. The current implementation normalizes those names, preserves
  explicit alternatives, and has a regression check for source support.
  Some generic job requirements still differ from dataset labels. For example,
  a request for sentence embeddings may leave room for tools other than
  Sentence Transformers.

On this machine the temporary live measurement files were
`/tmp/hiregraph-live-benchmark.json` and `/tmp/hiregraph-lahari-benchmark.json`.
The latter evaluation database was `/tmp/hiregraph-lahari-benchmark.sqlite`.
These files are local and are not needed to run the app elsewhere.

## Priorities for the next IDE

1. Benchmark the latest commit against Lahari's labels and preserve the JSON
   results. Compare failures by requirement and candidate. The initial recall
   and exact report metric have room to improve.
2. Verify that an explicit tool alias and a generic capability are scored with
   the right evidence. Confirm that introductory workshops, unrelated roles,
   contradictory dates and keyword stuffing do not receive undue credit.
3. Run Lahari's React client with mock mode off against the local API. Check a
   15-resume upload, SSE progress, individual PDF download and versioned rerank.
   Keep frontend changes on Lahari's branch.
4. Re-run tests and push only backend changes to `jay-branch`. Keep all
   credentials, SQLite databases, raw resumes and model files out of Git.

Reproduce the live labelled test from the Jay checkout:

```sh
git fetch origin
mkdir -p /tmp/hiregraph-lahari
git archive origin/lahari-branch datasets | tar -x -C /tmp/hiregraph-lahari
python -m backend.benchmark \
  --lahari-dataset /tmp/hiregraph-lahari/datasets \
  --output /tmp/hiregraph-lahari-benchmark.json
```

Codex service latency and rate limits can make a new 15-document evaluation
take several minutes. Use the observed SSE progress and metrics when judging
whether the run is healthy.
