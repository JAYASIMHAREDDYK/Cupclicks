// Aligned with shared/api-contract.json (v1.0.0) and the 12-agent backend upgrade

export const DEFAULT_WEIGHTS = {
  mandatorySkills: 45,
  relevantExperience: 25,
  preferredSkills: 15,
  relevantProjects: 10,
  education: 5,
};

export const WORKFLOW_AGENTS = [
  {
    id: 'document_parsing',
    name: 'Document Parsing',
    kind: 'deterministic',
    role: 'Ingestion',
    description: 'Extracts paginated text and layout blocks from PDF (PyMuPDF), DOCX (python-docx), and UTF-8 TXT with OCR fallback.',
  },
  {
    id: 'resume_extraction',
    name: 'Resume Extraction',
    kind: 'codex_inference',
    role: 'Extraction',
    description: 'Invokes Codex in an isolated sandbox to extract structured candidate profiles with verbatim quotes and page numbers.',
  },
  {
    id: 'jd_analysis',
    name: 'JD Analysis',
    kind: 'codex_inference',
    role: 'Requirements',
    description: 'Extracts mandatory/preferred skills, experience thresholds, education, and project expectations with source evidence and overrides.',
  },
  {
    id: 'skill_normalisation',
    name: 'Skill Normalisation',
    kind: 'deterministic',
    role: 'Normalisation',
    description: 'Normalises candidate and JD skill terms via curated aliases while protecting distinct technologies (Java vs JavaScript, SQL vs NoSQL).',
  },
  {
    id: 'missing_information',
    name: 'Missing Information',
    kind: 'deterministic',
    role: 'Completeness',
    description: 'Detects unstated, incomplete, or contradictory fields and keeps unknown scalar facts strictly null.',
  },
  {
    id: 'evidence_verification',
    name: 'Evidence Verification',
    kind: 'codex_inference',
    role: 'Verification',
    description: 'Verifies extracted claims, dates, and quotes against raw document text and coordinates targeted retries when evidence is inconsistent.',
  },
  {
    id: 'skill_matching',
    name: 'Skill Matching',
    kind: 'codex_inference',
    role: 'Matching',
    description: 'Combines exact/alias matches, RapidFuzz & MiniLM similarity, and Codex contextual verification to classify verified, transferable, and un-evidenced skills.',
  },
  {
    id: 'experience_analysis',
    name: 'Experience Analysis',
    kind: 'codex_inference',
    role: 'Experience',
    description: 'Separates relevant from irrelevant roles, deduplicates overlapping periods, and calculates credited experience months.',
  },
  {
    id: 'ranking',
    name: 'Ranking',
    kind: 'deterministic',
    role: 'Scoring',
    description: 'Deterministic Python scorer applying category weights, proportional redistribution, and stable tie-breaking.',
  },
  {
    id: 'report_generation',
    name: 'Report Generation',
    kind: 'codex_inference',
    role: 'Synthesis',
    description: 'Synthesises human-review screening narratives from immutable ranked scores, with explicitly labelled deterministic fallback.',
  },
  {
    id: 'report_verification',
    name: 'Report Verification',
    kind: 'deterministic',
    role: 'Audit',
    description: 'Validates that every generated report matches immutable ranked scores, facts, and cited evidence IDs.',
  },
  {
    id: 'supervisor',
    name: 'Supervisor',
    kind: 'orchestrator',
    role: 'Orchestration',
    description: 'LangGraph supervisor coordinating dynamic routing, parallel stages, bounded retries, failure isolation, and terminal completion.',
  },
];

// Maps legacy 6-agent IDs, US/UK spelling variants, and human titles to canonical 12-agent IDs
const AGENT_ID_ALIASES = {
  document_parsing: 'document_parsing',
  'document parsing': 'document_parsing',
  resume_extraction: 'resume_extraction',
  'resume extraction': 'resume_extraction',
  jd_analysis: 'jd_analysis',
  'jd analysis': 'jd_analysis',
  job_description: 'jd_analysis',
  'job description': 'jd_analysis',
  skill_normalisation: 'skill_normalisation',
  skill_normalization: 'skill_normalisation',
  'skill normalisation': 'skill_normalisation',
  'skill normalization': 'skill_normalisation',
  missing_information: 'missing_information',
  'missing information': 'missing_information',
  evidence_verification: 'evidence_verification',
  'evidence verification': 'evidence_verification',
  validation: 'evidence_verification',
  skill_matching: 'skill_matching',
  'skill matching': 'skill_matching',
  experience_analysis: 'experience_analysis',
  'experience analysis': 'experience_analysis',
  ranking: 'ranking',
  report_generation: 'report_generation',
  'report generation': 'report_generation',
  report: 'report_generation',
  report_verification: 'report_verification',
  'report verification': 'report_verification',
  supervisor: 'supervisor',
};

export function normalizeAgentId(rawId) {
  if (!rawId) return null;
  const cleaned = String(rawId).trim();
  const key = cleaned.toLowerCase().replace(/[\s-]+/g, '_');
  if (AGENT_ID_ALIASES[key]) return AGENT_ID_ALIASES[key];
  const spaceKey = cleaned.toLowerCase();
  if (AGENT_ID_ALIASES[spaceKey]) return AGENT_ID_ALIASES[spaceKey];
  return key;
}

export function getAgentMetadata(rawId) {
  const canonicalId = normalizeAgentId(rawId);
  const found = WORKFLOW_AGENTS.find((a) => a.id === canonicalId);
  if (found) return found;
  const label = String(rawId || 'Unknown Agent')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    id: canonicalId || 'unknown',
    name: label,
    kind: 'deterministic',
    role: 'Dynamic',
    description: `Dynamic backend agent reported by execution events (${rawId}).`,
  };
}

export const ALLOWED_RESUME_EXTENSIONS = ['.pdf', '.docx', '.txt'];
export const MAX_RESUME_FILE_BYTES = 10 * 1024 * 1024; // 10 MiB per shared/api-contract.json
export const MIN_RECOMMENDED_RESUMES = 10;
export const MAX_RESUMES_BATCH = 20;
