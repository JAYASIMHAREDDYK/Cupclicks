# Twelve-Agent Reference

All twelve agents live in `backend/agents/` and are orchestrated by `EvaluationRun` in `backend/workflow.py`.

## Execution Graph

1. `START -> supervise` (`SupervisorAgent`): validates 1 to 20 unique document IDs, detects whether the run is a rerank (`has_previous_version`), and allocates a 2-slot parsing semaphore.
2. `supervise -> parse` and `supervise -> jd` run in parallel:
   - `parse` (`Document Parsing Agent`): extracts paginated text from PDF (PyMuPDF, with Tesseract OCR only on scanned image pages under 2M area units), DOCX (python-docx), or UTF-8 TXT, redacts PII/contact info and prompt-injection blocks, and serves cached validated profiles keyed by `(PROFILE_VERSION, model, extension, sha256)` on initial evaluations or `previous["profiles"]` on reranks.
   - `jd` (`Job Description Agent`): uses LLM inference to extract mandatory skills, preferred skills, experience threshold, education, responsibilities, and project expectations anchored to verbatim quotes.
3. `parse -> extract` (`Resume Extraction Agent`): for uncached documents, invokes LLM inference per page-indexed resume to extract structured skills, employment, education, projects, certifications, and verbatim `evidence` items.
4. `[extract, jd] -> verify` (`Evidence Verification Agent`, wire ID `validation`):
   - Deterministically verifies every cited `evidenceId` against exact normalized page text, validates dates/ongoing flags/durations, enforces protected-characteristic guardrails on job requirements (`validate_job`), applies reviewer overrides (`apply_overrides`), and uses LLM inference only when fuzzy description similarity (`ratio >= 74`) requires semantic equivalence review.
   - Identifies recoverable extraction gaps (`retry_fields`).
5. Conditional edge from `verify` via `Supervisor.route(state["retries"])`:
   - If `retries` is non-empty: routes to `retry` (targeted re-extraction with `retryFields`) -> `reverify` (accepts retry only if it preserves or improves field counts and reduces retry fields) -> `normalise`.
   - Otherwise: routes directly to `normalise`.
6. `normalise` (`Skill Normalisation Agent`): merges equivalent candidate skill evidence using curated aliases (`ALIASES`) while keeping conflicting pairs distinct (`Java` vs `JavaScript`, `React` vs `React Native`, `AWS` vs `Azure`, `SQL` vs `NoSQL`), and deduplicates overlapping mandatory/preferred JD terms.
7. `normalise -> match` and `normalise -> experience` run in parallel:
   - `match` (`Skill Matching Agent`): runs exact/alias checks, excludes introductory/training-only mentions from verified credit, computes RapidFuzz lexical and `all-MiniLM-L6-v2` cosine similarity candidates, and batches ambiguous skill, project, and education checks through `ContextBatcher` (up to 6 candidate requests / 40 options per LLM call).
   - `experience` (`Experience Analysis Agent`): evaluates role relevance deterministically or via batched LLM classification (`supported`, `unsupported`, `unclear`), merges overlapping relevant intervals via `periods_union` without double-counting, and caps total experience at 1200 months.
8. `[match, experience] -> missing` (`Missing Information Agent`): records absent, incomplete, or contradictory fields (`not_stated`, `incomplete`, `contradictory`) separately from extraction failures (`candidateFailures`).
9. `missing -> rank` (`Ranking Agent`): deterministic Python fraction-based scoring across the five categories, proportional weight redistribution over applicable categories, normalization to 0–100, and stable tie-breaking `(-score, -mandatorySkillsFraction, candidateId)`.
10. `rank -> report` (`Report Generation Agent`): batches up to 6 candidates per LLM call to select up to 3 pre-verified strength IDs and 3 review recommendation IDs; falls back to `deterministic_fallback` with surfaced `narrativeFailure` if inference fails or returns invalid IDs.
11. `report -> verify_reports` (`Report Verification Agent`): audits every generated report against canonical ranking, evidence, missing info, and validation issues, replacing any mismatched draft with a verified deterministic report.
12. `verify_reports -> approve -> END` (`Supervisor Agent`): verifies the exact partition `ranked == reported` and `ranked | failed == planned` before publishing completion.
