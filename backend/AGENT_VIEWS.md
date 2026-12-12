# Twelve-agent workflow and frontend integration note

For Lahari: the twelve-agent backend is available on `jay-branch`. The
existing frontend can continue using the same endpoints, response formats,
SSE frame names and six agent IDs. No frontend or dataset file changed.
The shared OpenAPI contract is still the frontend's stable v1 contract.
Coordinate any shared contract change before opting the UI into this view.

An updated client can request `agentView=expanded` on
`GET /api/evaluations/{id}/stream`, `GET /api/evaluations/{id}/metrics` and
`GET /api/evaluations/{id}/rankings`. The default or `agentView=legacy`
preserves the v1 agent IDs. Pin the version and keep the view consistent when
reconnecting with `Last-Event-ID`. Sequence IDs can have gaps in the legacy view
because the cursor still refers to the persisted stream. Earlier saved
evaluations expose only the events recorded when they actually ran.

The six additional IDs are `document_parsing`, `skill_normalisation`,
`missing_information`, `experience_analysis`, `report_verification` and
`supervisor`. Evidence Verification keeps the original ID `validation`.
The expanded view uses the same field formats, with the larger agent enum and
up to twelve metrics rows. Use expanded metrics and events together for new
agent durations and attribution. Legacy metrics group parsing cache hits with
extraction, and experience inference with skill matching. Legacy rankings
map parsing and experience failures to extraction and skill matching.

Reranking reuses verified profiles and cached embeddings. The parsing agent
reports cache hits, and the extraction agent makes no inference calls on
reused profiles. Only newly run agents generate new events.

```sh
curl -N 'http://127.0.0.1:8000/api/evaluations/YOUR_ID/stream?version=1&agentView=expanded'
```
