# HireGraph AI Architecture

HireGraph AI separates untrusted document parsing, sandboxed LLM extraction/verification, local semantic candidate generation, deterministic Python scoring, and immutable versioned persistence.

## System Components

1. **React Frontend (`frontend/`)**:
   - Built with Vite, React 18, Tailwind CSS, Radix primitives, and Recharts.
   - Communicates exclusively over REST (`frontend/src/api/client.js`) and Server-Sent Events (`frontend/src/api/sse.js`) defined in `shared/api-contract.json`.
   - Requests `agentView=expanded` on stream, metrics, and rankings routes to display all twelve agents in real time.
2. **FastAPI Backend (`backend/main.py`)**:
   - Single-worker async HTTP + SSE service backed by SQLite WAL (`backend/storage.py`).
   - Enforces upload limits (1 to 20 files, 10 MiB max per file, PDF/DOCX/TXT only) and validates payloads via strict Pydantic v2 models (`backend/schemas.py`).
   - Exports individual or batch candidate reports to PDF using ReportLab (`backend/services/pdf_export.py`).
3. **LangGraph Orchestration (`backend/workflow.py`)**:
   - Compiles a directed `StateGraph` (`EvaluationRun.graph()`) connecting twelve specialized agents with parallel fan-out/fan-in and a single bounded conditional retry path.
   - Persists every workflow event (`evaluation_started`, `agent_started`, `agent_progress`, `agent_cache_hit`, `agent_retry`, `agent_completed`, `agent_failed`, `evaluation_completed`, `evaluation_failed`) to SQLite for replay and `Last-Event-ID` SSE resumption.
4. **Inference Layer (`backend/services/codex_provider.py`)**:
   - Primary engine: locally installed, authenticated OpenAI Codex CLI (`codex exec`, verified on `0.172.0`) executed via `asyncio.create_subprocess_exec` inside isolated temporary directories with `--sandbox read-only`, `-a never`, `mcp_servers={}`, `web_search="disabled"`, and tool features disabled.
   - Explicit rate-limit fallback: when `codex exec` returns `rate_limited` and `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) is configured in the host environment, `CodexInferenceProvider` logs a warning, validates the same synthetic probe against Gemini (`gemini-3.5-flash-lite` by default via `x-goog-api-key`), and surfaces `"codex-rate-limited -> gemini:<model>"` in `/api/health`.
   - All outputs are validated with `model_validate_json(..., strict=True)` against Pydantic schemas and cached by `(agent, instructions, schema, model, provider, reasoning_effort, input_payload)` SHA-256 hash.
5. **Local Semantic Embeddings (`backend/services/embeddings.py`)**:
   - Lazily loads `sentence-transformers/all-MiniLM-L6-v2` (pinned revision `c9745ed1d9f207416be6d2e6f8de32d1f16199bf`, `local_files_only=True` on CPU) and caches normalized vectors in SQLite.
   - Similarity alone never grants credit; it only proposes candidate options for contextual LLM verification.
6. **Persistence and Caching (`backend/storage.py`)**:
   - SQLite tables: `documents`, `records` (jobs, candidates, profiles, inference cache, embeddings, results, metrics), `versions`, and `events`.
   - Interrupted `queued` or `running` versions are recovered cleanly as `failed` on server restart (`Store.recover_interrupted()`).
