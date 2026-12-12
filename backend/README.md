# HireGraph AI backend

Run the API from the repository root. The backend uses the authenticated
Codex CLI for extraction, JD analysis, ambiguous evidence and match checks,
and report evidence selection. Python computes the ranks. The React client can
use the [shared OpenAPI contract](../shared/api-contract.json). It is also
available at `/openapi.json`.

## Local setup

Use Python 3.12 or newer and one Uvicorn worker. Keep the server bound to
localhost for the hackathon demo. Resume uploads and authenticated Codex usage
are available to callers who can reach the API, so a shared deployment needs
its own access controls before it can accept authorized private data.

```sh
python -m venv backend/.venv
source backend/.venv/bin/activate
python -m pip install -r backend/requirements.txt
codex --version
codex login status
```

Run `codex login` using the official CLI if authentication is missing. The
backend was verified with Codex CLI 0.172.0. A different release needs
verification of the structured output options and tool restrictions before it
can accept documents. An authenticated CLI default model is sufficient. The
backend does not require an `OPENAI_API_KEY`.

Prefetch the public MiniLM model once. During screening, the embedding stage
loads the local snapshot and caches vectors in SQLite.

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

For scanned PDF pages, install Tesseract English trained data. Set
`TESSDATA_PREFIX` to the directory containing `eng.traineddata` if PyMuPDF
cannot find it. Text PDFs, DOCX and UTF-8 TXT work without OCR.

```sh
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
curl -fsS 'http://127.0.0.1:8000/api/health?checkInference=true'
```

The live health check uses a synthetic structured inference and an isolation
probe. It verifies the expected output and rejects unexpected tool events.
Once the probe succeeds, subsequent calls on that server reuse its result.
Inference sends redacted text to the authenticated Codex service and uses a
temporary work directory, disabled tool features, read-only sandboxing and
non-interactive approvals. Treat the database as sensitive because it stores
authorized uploads and derived data.

| Environment variable | Default |
| --- | --- |
| `CODEX_BIN` | `codex` |
| `CODEX_MODEL` | Authenticated CLI default |
| `CODEX_REASONING_EFFORT` | `low` for shorter inference; use `medium` for more reasoning or leave blank for the CLI default |
| `CODEX_MAX_CONCURRENCY` | `2` |
| `CODEX_TIMEOUT_SECONDS` | `120` per attempt |
| `CODEX_MAX_RETRIES` | `1` retry with backoff |
| `CODEX_CACHE_ENABLED` | `true` for successful inference responses |
| `HIREGRAPH_DB` | `backend/data/hiregraph.sqlite` |
| `HIREGRAPH_EMBEDDING_PATH` | Pinned MiniLM snapshot in the standard local model cache |
| `HIREGRAPH_CORS_ORIGINS` | Local Vite origins on port 5173 |

## Screening flow

1. Upload 1–20 supported documents using repeated `files` multipart parts.
   Store the document IDs returned by the API.
2. Create a job or job description with structured overrides and weights.
3. Start an evaluation with `jobId` and `documentIds`. The response includes
   the evaluation ID and version.
4. Read `/api/evaluations/{id}/stream?version=1` to follow persisted
   `workflow` events. Resume with `Last-Event-ID` and the same version.
5. Get rankings and individual reports when the evaluation completes. Pass
   `candidateId` to the export route to download one PDF.
6. Rerank from a completed version with a description, structured requirements
   or weight change. Prior versions are preserved. Reranks reuse the base
   candidate profiles and any previously computed embeddings and do not
   reparse the documents.

A candidate ID is the corresponding document ID. Resumes can fail
individually and will appear in `candidateFailures`. If contextual matching
fails after extraction, the ranking keeps verified evidence and unresolved
matches earn no credit. Read the candidate failure alongside that ranking.
Reports preserve the
verified snapshot if Codex is unavailable during narrative selection and
label that outcome. Ranking gives credit to verified skills. Transferable
skills appear separately so reviewers can ask about them. Missing information
is exposed separately from verification issues.

The first run includes the synthetic probe and may take several minutes for a
full batch. Latency varies with the subscription and service load. Timeouts,
rate limits and validated report fallback are surfaced by the API. Version and
report snapshots survive restarts. A run interrupted by restart is marked
failed and its recorded events remain available.

## Checks and benchmark

```sh
python -m pip install -r backend/requirements-dev.txt
python -m pytest -q backend/tests
python -m backend.benchmark --output /tmp/hiregraph-benchmark.json
```

The tests use explicitly labelled doubles for isolated contract and workflow
checks. The benchmark uses the real runtime against ten labelled synthetic
resumes and then reranks them. It measures exact field agreement, verified
skill precision/recall/F1, Spearman correlation using average ranks for ties,
missing-information F1 and report consistency against verified snapshots and
skill labels. Undefined metrics are null. Results describe the supplied
fixtures and do not estimate performance on hidden data.

The benchmark accepts an external JSON manifest via `--manifest`. A
manifest has `name`, `jobDescription`, `documents` and an optional
`rerank` request body without `baseVersion`. Each document has a `file`
relative to the manifest, a `profileFields` map from JSON Pointer to expected
value, `missingFields`, `verifiedSkills`, and an integer `rankGroup`
where lower ranks are stronger and equal values are ties. `--db` retains the
evaluation and publishes the measured accuracy in that version's metrics
response.

To run against Lahari's labelled data, point the benchmark at the
`datasets/` directory on `lahari-branch`. This can be a separate checkout or
a temporary archive of that directory.

```sh
python -m backend.benchmark --lahari-dataset /path/to/datasets --output /tmp/hiregraph-lahari.json
```

For this dataset, field accuracy checks names (ignoring case and whitespace), employment record counts and
explicitly empty education entries. The missing-information comparison uses
the labelled education and employment-date categories. Ranking correlation
uses the center of each label's expected rank range, with ties averaged.
