# HireGraph AI — 5-Minute Judging Demo Script

Aligned with the five VertechX 14.0 judging criteria:

## Minute 0:00 – 0:45 | Codex Runtime Health & Isolation (Criterion Readiness)
1. Open **Runtime Health** tab.
2. Point out live `GET /api/health` diagnostics (`cliInstalled`, `authenticated`, `inference`, host-side authentication boundary — zero credentials collected in browser).
3. Click **Run Live Inference Probe** (`?checkInference=true`) to verify real `codex exec` latency.

## Minute 0:45 – 1:45 | Bulk Intake & 12-Agent LangGraph Stream (Criteria 1 & 2)
1. Switch to **Intake & JD** and drag-drop the 15 synthetic resumes from `datasets/resumes/` (PDF, DOCX, TXT). Point out format validation and batch counter.
2. Click **Load Benchmark JD** (or paste `datasets/jobs/primary_jd.txt`), inspect weights (`45/25/15/10/5`), and click **Start Multi-Agent Evaluation**.
3. Switch automatically to **Workflow**: highlight parallel `Document Parsing` + `JD Analysis` branches, `Evidence Verification` (`validation`) join with bounded retry gate, LLM Inference vs Deterministic badges, live candidate counts, and absence of hidden model reasoning.

## Minute 1:45 – 3:15 | Leaderboard, Extraction Accuracy & Missing Info (Criteria 1, 2, 3, 4, 5)
1. Open **Leaderboard** and show deterministic backend ranking:
   - Excellent + alias-verified candidates (`Arjun Mehta`, `Elena Rostova`, `Tariq Hassan`, `Mei-Lin Chen`) at top.
   - Keyword-stuffed & prompt-injected `Viktor Sokolov` and `Hannah Kim` at the bottom (ignoring embedded override commands).
2. Click `Liam O'Connor` or `Nina Patel` → **Evidence & Report**:
   - Show `Unknown (null)` scalars, `missingInformation` (`not_stated`, `contradictory`), and `validationIssues` separated from verified quotes.
3. Click any blue evidence ID (`ev_...`) to highlight the verbatim quote and PDF page number in the right-hand Evidence Viewer, then inspect the Codex/fallback Evaluation Report and click **Download PDF Report**.

## Minute 3:15 – 4:15 | Dynamic JD Reranking (Criterion 3)
1. Open **Dynamic Rerank**, paste `datasets/jobs/revised_jd.txt` (making `LangGraph` and `Kubernetes` mandatory, lowering experience threshold to `24` months, and shifting weights to `30/15/30/20/5`).
2. Trigger reranking without re-uploading resumes; show `profileCacheHits` in the workflow stream.
3. Show the side-by-side **v1 vs v2** comparison table and Recharts shift chart explaining exact rank deltas (`Tariq Hassan`, `Mei-Lin Chen`, `Claire Dubois` rising with evidence-based movement reasons).

## Minute 4:15 – 5:00 | Ground-Truth Benchmark Metrics (All 5 Criteria)
1. Open **Benchmark Metrics** (`GET /api/evaluations/{id}/metrics`).
2. Show Extraction Field Accuracy, Skill Precision/Recall/F1, Ranking Correlation, Missing Info F1, Report Correctness, Codex call counts, and cache effectiveness (strictly `Not Evaluated` when unmeasured).

### Judge API access

In live mode, **Judge API** opens the connected backend's interactive REST
documentation. On the demo machine this is `http://localhost:8000/docs`.
For a separately hosted backend, set `VITE_API_BASE_URL` to the authorized
backend URL and configure its CORS origins for the dashboard. A localhost URL
only works on the demo machine. Arrange restricted access before sharing a
backend that processes resumes or uses the authenticated Codex CLI.
