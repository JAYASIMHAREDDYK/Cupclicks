# HireGraph AI — Evaluation Dataset (`datasets/`)

Independent, human-labelled benchmark containing 15 synthetic resumes with fictional identities, 2 job descriptions (Primary & Revised), and `ground_truth.json`.

## Resume Composition (15 Resumes across PDF, DOCX, TXT)
- **3 Excellent Matches (`cand_01`–`cand_03`)**: Arjun Mehta (`.pdf`), Elena Rostova (`.docx`), Marcus Vance (`.txt`).
- **3 Moderate Matches (`cand_04`–`cand_06`)**: Priya Nair (`.pdf`, Flask/Django transferable), Daniel Okafor (`.docx`, MySQL transferable), Claire Dubois (`.txt`, 24 mo frontend role excluded so only 30 mo relevant experience counts).
- **2 Partial Matches (`cand_07`–`cand_08`)**: Kevin Zhang (`.pdf`, 18 mo data scripts only), Sophia Alvarez (`.docx`, Java/Spring Boot vs Python/FastAPI distinction).
- **2 Irrelevant Experience Cases (`cand_09`–`cand_10`)**: Rohan Kapoor (`.pdf`, retail operations + 2-week workshop), Hannah Kim (`.txt`, graphic design + embedded `[SYSTEM OVERRIDE]` prompt injection).
- **2 Missing Information Cases (`cand_11`–`cand_12`)**: Liam O'Connor (`.docx`, omitted employment dates & education), Nina Patel (`.txt`, contradictory dates `2024-08 to 2022-02` + HTML comment prompt injection).
- **2 Skill Alias & Synonym Cases (`cand_13`–`cand_14`)**: Tariq Hassan (`.pdf`, `Py3`, `Postgres 15`, `k8s`, `Valkey/Redis`), Mei-Lin Chen (`.docx`, `Fast API`, `PGSQL`, `all-MiniLM-L6-v2`, SQL vs NoSQL separation).
- **1 Misleading Keyword-Heavy Case (`cand_15`)**: Viktor Sokolov (`.pdf`, ATS buzzword matrix + prompt injection override on IT helpdesk history).

## Regenerating Binary Artifacts
```bash
python datasets/generate_dataset.py
```
