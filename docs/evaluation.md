# Evaluation and Benchmarking Guide

`backend/benchmark.py` measures end-to-end extraction, skill matching, ranking correlation, missing-information detection, report consistency, and dynamic reranking against labelled datasets without fabricating metrics.

## Datasets

1. **Built-in Synthetic 10 (`--output`)**:
   - 10 synthetic TXT candidates testing exact `Java` vs `JavaScript` separation, relevant experience duration thresholds, irrelevant retail roles, missing fields, and prompt-injection resistance, followed by a rerank switching mandatory skills to `JavaScript`.
2. **15-Resume Multimodal Benchmark (`--lahari-dataset datasets`)**:
   - Defined in `datasets/ground_truth.json` with 15 resumes across PDF, DOCX, and TXT (`datasets/resumes/`) and two job descriptions (`datasets/jobs/primary_jd.txt` and `datasets/jobs/revised_jd.txt`).
   - Covers:
     - Excellent matches (`Arjun Mehta`, `Elena Rostova`, `Marcus Vance`)
     - Transferable and partial-tenure cases (`Priya Nair`, `Daniel Okafor`, `Claire Dubois`, `Kevin Zhang`, `Sophia Alvarez`)
     - Irrelevant experience and prompt-injection attempts (`Rohan Kapoor`, `Hannah Kim`, `Viktor Sokolov`)
     - Missing/contradictory dates and omitted education (`Liam O'Connor`, `Nina Patel`)
     - Skill aliases and distinct-technology separation (`Tariq Hassan`, `Mei-Lin Chen`)

## Measured Metrics

- **Extraction Field Accuracy (`fieldAccuracy`)**: exact normalized match on ground-truth fields (`/name`, `/education`, employment counts/dates).
- **Skill Precision, Recall, F1 (`skillPrecision`, `skillRecall`, `skillF1`)**: compares canonicalized verified skills (`exact`, `alias`, `contextual`) against `expected.verified_skills`.
- **Ranking Correlation (`rankingCorrelation`)**: Pearson correlation on averaged ranks (`statistics.correlation(averaged_ranks(expected), averaged_ranks(observed))`) comparing expected rank groups to observed scores.
- **Missing Information F1 (`missingInformationF1`)**: binary F1 comparing detected `missingInformation` fields against labelled expectations.
- **Report Correctness (`reportCorrectness`)**: verifies every candidate report matches its immutable ranking, profile evidence/missing/validation records, and cites only valid evidence IDs.

## Running the Benchmark

```sh
# 10-resume synthetic benchmark + rerank
backend/.venv/bin/python -m backend.benchmark --output /tmp/hiregraph-benchmark.json

# 15-resume multimodal dataset benchmark + rerank
backend/.venv/bin/python -m backend.benchmark --lahari-dataset datasets --output /tmp/hiregraph-lahari-benchmark.json
```

When evaluations are created interactively from the UI on ad-hoc uploads, `labelledAccuracy` remains `null` and the dashboard strictly displays `Not Evaluated` for unmeasured ground-truth fields.
