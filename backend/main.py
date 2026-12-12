"""HireGraph AI API. Run locally with uvicorn backend.main:app."""

import asyncio
from contextlib import asynccontextmanager
import hashlib
import json
import logging
import os
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, Header, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse, Response, StreamingResponse

from backend.schemas import LEGACY_AGENTS, CreateEvaluation, CreateJob, Id, Rerank, ScoringWeights
from backend.services.codex_provider import CodexInferenceProvider, InferenceError
from backend.services.documents import MAX_BYTES, cleaned_filename, upload_type
from backend.services.embeddings import Embeddings
from backend.services.pdf_export import export_pdf
from backend.storage import Store, StoreError, default_metrics, utc_now
from backend.workflow import EvaluationRun

LOGGER = logging.getLogger(__name__)
ROOT = Path(__file__).resolve().parents[1]
VersionQuery = Annotated[int | None, Query(ge=1)]
AgentView = Annotated[Literal["legacy", "expanded"], Query()]
LEGACY_FAILURE_AGENTS = {"document_parsing": "resume_extraction", "experience_analysis": "skill_matching"}



def error_response(status, code, message, details=None):
    return JSONResponse(dict(code=code, message=message, details=details or []), status_code=status)


def create_app(*, db_path=None, provider_factory=CodexInferenceProvider, embeddings_factory=Embeddings):
    @asynccontextmanager
    async def lifespan(app):
        path = Path(db_path or os.environ.get("HIREGRAPH_DB", ROOT / "backend/data/hiregraph.sqlite"))
        store = Store(path)
        store.recover_interrupted()
        app.state.store = store
        app.state.provider = provider_factory(store)
        app.state.embeddings = embeddings_factory(store)
        app.state.tasks = set()
        try:
            yield
        finally:
            tasks = list(app.state.tasks)
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            store.engine.dispose()

    app = FastAPI(title="HireGraph AI", version="1.0.0", lifespan=lifespan)
    origins = os.getenv("HIREGRAPH_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    app.add_middleware(CORSMiddleware, allow_origins=[item.strip() for item in origins.split(",") if item.strip()],
                       allow_methods=["GET", "POST"], allow_headers=["Content-Type", "Last-Event-ID"],
                       expose_headers=["Content-Disposition"])

    def contract():
        if app.openapi_schema is None:
            app.openapi_schema = json.loads((ROOT / "shared/api-contract.json").read_text())
        return app.openapi_schema

    app.openapi = contract

    @app.exception_handler(StoreError)
    async def handle_store_error(_, exc):
        return error_response(exc.status, exc.code, str(exc))

    @app.exception_handler(RequestValidationError)
    async def handle_invalid_request(_, exc):
        return error_response(422, "invalid_request", "Request could not be validated.", [
            dict(field="/" + "/".join(str(value) for value in error["loc"]), message=error["msg"])
            for error in exc.errors()
        ])

    @app.exception_handler(HTTPException)
    async def handle_http_error(_, exc):
        if exc.status_code == 404:
            return error_response(404, "not_found", "Resource not found.")
        return error_response(exc.status_code, "invalid_request", "HTTP request could not be processed.")

    @app.exception_handler(Exception)
    async def handle_unexpected(_, exc):
        LOGGER.error("Request failed with %s", type(exc).__name__)
        return error_response(500, "internal_error", "An unexpected server error occurred.")

    def results(evaluation_id, version_number):
        version = app.state.store.version(evaluation_id, version_number)
        if version["status"] in ("queued", "running"):
            raise StoreError(409, "not_ready", "Evaluation is still running.")
        if version["status"] != "completed":
            raise StoreError(409, "result_unavailable", "Evaluation did not produce a ranking.")
        data = app.state.store.get("results", Store.key(version))
        if data is None:
            raise StoreError(500, "internal_error", "Evaluation snapshot is unavailable.")
        return data

    async def ensure_codex():
        try:
            await app.state.provider.ensure_ready()
        except InferenceError as exc:
            raise StoreError(503, "codex_unavailable", exc.message) from exc

    def start(version):
        run = EvaluationRun(app.state.store, app.state.provider, app.state.embeddings, version.copy())
        task = asyncio.create_task(run.run())
        app.state.tasks.add(task)

        def collect(finished):
            app.state.tasks.discard(finished)
            if not finished.cancelled() and (error := finished.exception()) is not None:
                LOGGER.error("Screening task failed with %s", type(error).__name__)

        task.add_done_callback(collect)
        return version

    @app.get("/api/health")
    async def health(checkInference: bool = False):
        provider = app.state.provider
        version = authenticated = failure = None
        installed = False
        try:
            version, authenticated = await provider.installation()
            installed = True
            if not authenticated:
                raise InferenceError("authentication_failed", "Run the official Codex login command.")
            if checkInference:
                await provider.ensure_ready()
            failure = provider.probe_error
        except InferenceError as exc:
            failure = exc
        latency = provider.probe_latency
        inference = ("failed" if provider.probe_error else "passed" if latency is not None else "not_checked")
        result = dict(status="unavailable" if failure else ("ok" if latency is not None else "degraded"),
                      cliInstalled=installed, cliVersion=version, authenticated=authenticated, inference=inference,
                      configuredModel=getattr(provider, "configured_model", provider.model),
                      inferenceLatencyMs=latency, checkedAt=utc_now(),
                      error=failure.as_dict() if failure else None)
        return JSONResponse(result, status_code=503 if failure else 200)

    @app.post("/api/resumes/upload", status_code=201)
    async def upload(request: Request):
        if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "multipart/form-data":
            raise StoreError(415, "unsupported_media_type", "Send a multipart/form-data upload.")
        length = request.headers.get("content-length")
        if length and length.isdecimal() and int(length) > 20 * MAX_BYTES + 1024 * 1024:
            raise StoreError(413, "payload_too_large", "Upload exceeds the supported batch size.")
        try:
            async with request.form(max_files=20, max_fields=0) as form:
                files = form.getlist("files")
                if not files or len(files) != len(form.multi_items()) or not all(isinstance(file, UploadFile) for file in files):
                    raise StoreError(422, "invalid_request", "Send 1–20 files as repeated files parts.")
                uploads = []
                for file in files:
                    filename = cleaned_filename(file.filename or "")
                    data = await file.read(MAX_BYTES + 1)
                    if len(data) > MAX_BYTES:
                        raise StoreError(413, "payload_too_large", "A resume exceeds the 10 MiB per-file limit.")
                    if not upload_type(filename, data):
                        raise StoreError(415, "unsupported_media_type", "Use PDF, DOCX or UTF-8 TXT resumes.")
                    uploads.append((filename, hashlib.sha256(data).hexdigest(), data))
        except HTTPException as exc:
            raise StoreError(422, "invalid_request", "Invalid multipart body or too many files.") from exc
        return {"documents": app.state.store.add_documents(uploads)}

    @app.post("/api/jobs", status_code=201)
    async def create_job(payload: CreateJob):
        overrides = payload.overrides.model_dump(exclude_unset=True)
        from backend.agents.validation import job_requirement_allowed
        if any(not job_requirement_allowed(item) for value in overrides.values() if isinstance(value, list) for item in value):
            raise StoreError(422, "invalid_request", "Scoring overrides must be related to job qualifications.")
        try:
            weights = ScoringWeights.model_validate(payload.weights.model_dump(exclude_unset=True) if payload.weights else {})
        except ValueError as exc:
            raise StoreError(422, "invalid_request", "At least one weight must be positive.") from exc
        return app.state.store.create_job(payload.description, overrides, weights.model_dump())

    @app.post("/api/evaluations", status_code=202)
    async def create_evaluation(payload: CreateEvaluation):
        await ensure_codex()
        return start(app.state.store.create_version(payload.jobId, payload.documentIds))

    @app.get("/api/evaluations/{id}/stream")
    async def stream(id: Id, version: VersionQuery = None, agentView: AgentView = "legacy",
                     last_event_id: Annotated[int | None, Header(alias="Last-Event-ID", ge=0)] = None):
        selected = app.state.store.version(id, version)

        async def data():
            cursor = last_event_id or 0
            heartbeat = asyncio.get_running_loop().time()
            while True:
                items = app.state.store.list_events(selected, cursor)
                if not items:
                    state = app.state.store.version(id, selected["version"])
                    if state["status"] in ("completed", "failed"):
                        items = app.state.store.list_events(selected, cursor)
                        if not items:
                            return
                for event in items:
                    cursor = event["sequence"]
                    if agentView == "legacy" and event["agent"] is not None and event["agent"] not in LEGACY_AGENTS:
                        continue
                    yield f'event: workflow\nid: {cursor}\ndata: {json.dumps(event, separators=(",", ":"))}\n\n'
                    if event["type"] in ("evaluation_completed", "evaluation_failed"):
                        return
                if asyncio.get_running_loop().time() - heartbeat >= 15:
                    yield ": heartbeat\n\n"
                    heartbeat = asyncio.get_running_loop().time()
                await asyncio.sleep(0.1)

        return StreamingResponse(data(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    @app.get("/api/evaluations/{id}/rankings")
    async def rankings(id: Id, version: VersionQuery = None, agentView: AgentView = "legacy"):
        snapshot = results(id, version)["rankings"]
        if agentView == "legacy":
            failures = [failure | {"agent": LEGACY_FAILURE_AGENTS.get(failure["agent"], failure["agent"])}
                        for failure in snapshot["candidateFailures"]]
            return snapshot | {"candidateFailures": failures}
        return snapshot

    @app.get("/api/candidates/{id}")
    async def candidate(id: Id):
        data = app.state.store.get("candidate", id)
        if data is None:
            raise StoreError(404, "not_found", "Candidate not found.")
        return data

    @app.get("/api/evaluations/{id}/reports/{candidateId}")
    async def report(id: Id, candidateId: Id, version: VersionQuery = None):
        data = results(id, version)["reports"].get(candidateId)
        if data is None:
            raise StoreError(404, "not_found", "Candidate report not found.")
        return data

    @app.post("/api/evaluations/{id}/rerank", status_code=202)
    async def rerank(id: Id, payload: Rerank):
        changes = payload.model_dump(exclude_unset=True)
        from backend.agents.validation import job_requirement_allowed
        if any(not job_requirement_allowed(item) for value in changes.get("overrides", {}).values()
               if isinstance(value, list) for item in value):
            raise StoreError(422, "invalid_request", "Scoring overrides must be related to job qualifications.")
        await ensure_codex()
        return start(app.state.store.rerank(id, changes))

    @app.get("/api/evaluations/{id}/export")
    async def export(id: Id, version: VersionQuery = None, candidateId: Id | None = None):
        snapshot = results(id, version)
        available = snapshot["reports"]
        if candidateId is not None:
            if candidateId not in available:
                raise StoreError(404, "not_found", "Candidate report not found.")
            reports = [available[candidateId]]
        else:
            reports = [available[row["candidateId"]] for row in snapshot["rankings"]["rankings"]]
        pdf = await asyncio.to_thread(export_pdf, reports)
        filename = f'hiregraph-{id}-v{snapshot["rankings"]["evaluation"]["version"]}.pdf'
        return Response(pdf, media_type="application/pdf",
                        headers={"Content-Disposition": f'attachment; filename="{filename}"'})

    @app.get("/api/evaluations/{id}/metrics")
    async def metrics(id: Id, version: VersionQuery = None, agentView: AgentView = "legacy"):
        current = app.state.store.version(id, version)
        metrics = app.state.store.get("metrics", Store.key(current)) or default_metrics(current)
        if agentView == "expanded":
            return metrics
        rows = {row["agent"]: row for row in metrics["agents"]}
        for expanded, legacy in LEGACY_FAILURE_AGENTS.items():
            if expanded in rows and legacy in rows:
                source, target = rows[expanded]["counts"], rows[legacy]["counts"]
                for field in ("inferenceCalls", "inferenceLatencyMs", "inferenceCacheHits", "profileCacheHits"):
                    target[field] += source[field]
        return metrics | {"agents": [rows[name] for name in LEGACY_AGENTS]}

    return app


app = create_app()
