// Aligned strictly with shared/api-contract.json (v1.0.0)

export const DEFAULT_WEIGHTS = {
  mandatorySkills: 45,
  relevantExperience: 25,
  preferredSkills: 15,
  relevantProjects: 10,
  education: 5,
};

export const WORKFLOW_AGENTS = [
  {
    id: 'resume_extraction',
    name: 'Resume Extraction Agent',
    kind: 'codex_inference',
    dependsOn: [],
    description: 'Parses PDF/DOCX/TXT documents and invokes Codex to extract structured candidate profiles with verbatim quotes and page numbers.',
  },
  {
    id: 'job_description',
    name: 'Job Description Agent',
    kind: 'codex_inference',
    dependsOn: [],
    description: 'Extracts mandatory/preferred skills, experience minimums, education, and project expectations with JD source quotes and reviewer overrides.',
  },
  {
    id: 'validation',
    name: 'Validation Agent',
    kind: 'deterministic',
    dependsOn: ['resume_extraction', 'job_description'],
    conditionalRetryTarget: 'resume_extraction',
    description: 'Cross-checks quotes, dates, and durations against source text; triggers up to one targeted extraction retry per candidate when needed.',
  },
  {
    id: 'skill_matching',
    name: 'Skill Matching Agent',
    kind: 'codex_inference',
    dependsOn: ['validation'],
    description: 'Combines exact normalization, curated aliases, RapidFuzz/MiniLM similarity, and Codex contextual verification without conflating distinct skills.',
  },
  {
    id: 'ranking',
    name: 'Ranking Agent',
    kind: 'deterministic',
    dependsOn: ['skill_matching'],
    description: 'Deterministic Python calculator applying category weights, proportional weight redistribution, and stable tie-breaking.',
  },
  {
    id: 'report',
    name: 'Report Agent',
    kind: 'codex_inference',
    dependsOn: ['ranking'],
    description: 'Synthesizes evidence-cited human review reports from immutable ranked snapshots, with deterministic fallback if narrative inference fails.',
  },
];

export const ALLOWED_RESUME_EXTENSIONS = ['.pdf', '.docx', '.txt'];
export const MAX_RESUME_FILE_BYTES = 10 * 1024 * 1024; // 10 MiB per shared/api-contract.json
export const MIN_RECOMMENDED_RESUMES = 10;
export const MAX_RESUMES_BATCH = 20;
