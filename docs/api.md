# API and SSE Contract Reference

The authoritative machine-readable contract is `shared/api-contract.json` (served at `/openapi.json` and `/docs`).

## Endpoints

| Method | Path | Purpose | Status Codes |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Check CLI availability, host auth, and latest or live (`?checkInference=true`) probe | `200`, `422`, `500`, `503` |
| `POST` | `/api/resumes/upload` | Upload 1–20 PDF/DOCX/TXT resumes (`files` multipart field, max 10 MiB each) | `201`, `413`, `415`, `422`, `500` |
| `POST` | `/api/jobs` | Persist job description, optional `overrides`, and optional `weights` | `201`, `422`, `500` |
| `POST` | `/api/evaluations` | Queue version 1 screening evaluation (`jobId`, `documentIds`) | `202`, `404`, `422`, `500`, `503` |
| `GET` | `/api/evaluations/{id}/stream` | Stream persisted `workflow` SSE frames (`version`, `agentView=legacy\|expanded`, `Last-Event-ID`) | `200`, `404`, `422`, `500` |
| `GET` | `/api/evaluations/{id}/rankings` | Retrieve ranked candidates, score breakdowns, previous rankings, and change reasons | `200`, `404`, `409`, `422`, `500` |
| `GET` | `/api/candidates/{id}` | Retrieve validated `CandidateProfile` or persisted extraction failure | `200`, `404`, `422`, `500` |
| `GET` | `/api/evaluations/{id}/reports/{candidateId}` | Retrieve verified candidate screening report and cited evidence | `200`, `404`, `409`, `422`, `500` |
| `POST` | `/api/evaluations/{id}/rerank` | Start a new evaluation version reusing cached candidate profiles and embeddings | `202`, `404`, `409`, `422`, `500`, `503` |
| `GET` | `/api/evaluations/{id}/export` | Download ReportLab PDF for all ranked candidates or a single `candidateId` | `200`, `404`, `409`, `422`, `500` |
| `GET` | `/api/evaluations/{id}/metrics` | Retrieve runtime duration, per-agent counts, cache hits, and `labelledAccuracy` | `200`, `404`, `422`, `500` |

## Agent Views (`legacy` vs `expanded`)

- Default (`agentView=legacy`): exposes the original 6 wire agent IDs (`resume_extraction`, `job_description`, `validation`, `skill_matching`, `ranking`, `report`), rolling `document_parsing` cache hits into `resume_extraction` and `experience_analysis` metrics into `skill_matching`.
- Expanded (`agentView=expanded`): exposes all 12 wire IDs (`supervisor`, `document_parsing`, `resume_extraction`, `job_description`, `validation`, `skill_normalisation`, `skill_matching`, `experience_analysis`, `missing_information`, `ranking`, `report`, `report_verification`).

## SSE Frame Format

Each frame uses event name `workflow`, monotonic integer `id` matching `sequence`, and JSON payload:

```text
event: workflow
id: 3
data: {"evaluationId":"eval_...","version":1,"sequence":3,"at":"2026-12-12T06:00:00.000Z","type":"agent_completed","agent":"document_parsing","candidateId":null,"durationMs":42,"error":null,"counts":{"processedCandidates":3,"totalCandidates":3,"inferenceCalls":0,"inferenceCacheHits":0,"profileCacheHits":0,"inferenceLatencyMs":0}}
```
