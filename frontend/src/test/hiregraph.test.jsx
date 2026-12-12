import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { mapDiagnosticMessage } from '@/api/errors';
import { ResumeUploadZone } from '@/components/intake/ResumeUploadZone';
import { JobDescriptionEditor } from '@/components/intake/JobDescriptionEditor';
import { DEFAULT_WEIGHTS, normalizeAgentId } from '@/api/contract';
import { MultiAgentWorkflowPanel } from '@/components/workflow/MultiAgentWorkflowPanel';
import { LeaderboardPanel } from '@/components/leaderboard/LeaderboardPanel';
import { CandidateDetailPanel } from '@/components/candidate/CandidateDetailPanel';
import { DynamicRerankPanel } from '@/components/rerank/DynamicRerankPanel';
import { BenchmarkPanel } from '@/components/benchmark/BenchmarkPanel';
import App from '@/App';

describe('Health diagnostics mapping', () => {
  it('maps all required Codex & backend error states clearly', () => {
    expect(mapDiagnosticMessage(null, new Error('ECONNREFUSED')).title).toBe('Backend Disconnected');
    expect(mapDiagnosticMessage({ status: 'unavailable', cliInstalled: false, authenticated: null, inference: 'failed', error: null }).title).toBe('Codex Not Installed');
    expect(mapDiagnosticMessage({ status: 'unavailable', cliInstalled: true, authenticated: false, inference: 'failed', error: null }).title).toBe('Authentication Required');
    expect(mapDiagnosticMessage({ status: 'degraded', cliInstalled: true, authenticated: true, inference: 'failed', error: { code: 'rate_limited', message: 'Limit', retryable: true } }).title).toBe('Usage Limit Reached');
    expect(mapDiagnosticMessage({ status: 'degraded', cliInstalled: true, authenticated: true, inference: 'failed', error: { code: 'timeout', message: 'Timed out', retryable: true } }).title).toBe('Request Timed Out');
    expect(mapDiagnosticMessage({ status: 'unavailable', cliInstalled: true, authenticated: true, inference: 'failed', error: { code: 'inference_failed', message: 'Failed', retryable: false } }).title).toBe('Inference Unavailable');
    expect(mapDiagnosticMessage({ status: 'ok', cliInstalled: true, cliVersion: '0.1.0', authenticated: true, inference: 'passed', error: null }).title).toBe('Codex Runtime Ready');
  });
});

describe('Bulk resume upload & JD editor', () => {
  it('rejects invalid extensions and warns on duplicate files', () => {
    const onFilesChange = vi.fn();
    render(
      <ResumeUploadZone
        files={[]}
        onFilesChange={onFilesChange}
        uploadProgress={0}
        uploading={false}
        uploadedDocuments={[]}
        uploadError={null}
      />
    );

    const input = screen.getByTestId('resume-file-input');
    const badFile = new File(['bad'], 'malware.exe', { type: 'application/octet-stream' });
    const goodFile = new File(['python resume'], 'arjun.pdf', { type: 'application/pdf' });

    fireEvent.change(input, { target: { files: [badFile, goodFile] } });
    expect(screen.getByText(/Unsupported format for "malware.exe"/i)).toBeInTheDocument();
    expect(onFilesChange).toHaveBeenCalledTimes(1);
    expect(onFilesChange.mock.calls[0][0]).toHaveLength(1);
  });

  it('prevents evaluation launch when all scoring weights are zero', () => {
    const onStart = vi.fn();
    render(
      <JobDescriptionEditor
        jdState={{
          description: 'Need Python developer',
          overrides: {
            mandatorySkills: [],
            preferredSkills: [],
            minimumRelevantMonths: null,
            education: [],
            responsibilities: [],
            projectExpectations: [],
          },
          weights: {
            mandatorySkills: 0,
            relevantExperience: 0,
            preferredSkills: 0,
            relevantProjects: 0,
            education: 0,
          },
        }}
        onChange={vi.fn()}
        onStartEvaluation={onStart}
        canStart={true}
        submitting={false}
      />
    );

    expect(screen.getByText(/At least one scoring category weight must be greater than zero/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Multi-Agent Evaluation/i })).toBeDisabled();
  });

  it('triggers Start Evaluation when valid', () => {
    const onStart = vi.fn();
    render(
      <JobDescriptionEditor
        jdState={{
          description: 'Senior Backend Engineer with Python & FastAPI',
          overrides: {
            mandatorySkills: ['Python'],
            preferredSkills: [],
            minimumRelevantMonths: 36,
            education: [],
            responsibilities: [],
            projectExpectations: [],
          },
          weights: { ...DEFAULT_WEIGHTS },
        }}
        onChange={vi.fn()}
        onStartEvaluation={onStart}
        canStart={true}
        submitting={false}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Start Multi-Agent Evaluation/i }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});

describe('Twelve-Agent workflow, leaderboard, evidence viewer, rerank, and benchmark', () => {
  const sampleEval = {
    evaluationId: 'eval_1',
    jobId: 'job_1',
    version: 2,
    previousVersion: 1,
    status: 'completed',
    documentIds: ['cand_01', 'cand_02'],
    scoringDate: '2026-12-12',
    createdAt: '2026-12-12T04:00:00Z',
    finishedAt: '2026-12-12T04:01:00Z',
    error: null,
  };

  it('visualises all twelve dynamic agents and observed execution timeline from events', () => {
    render(
      <MultiAgentWorkflowPanel
        evaluation={sampleEval}
        agentStates={{
          supervisor: { status: 'running', durationMs: 40, retries: 0, observedOrder: 1, counts: { processedCandidates: 2, totalCandidates: 2, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 0 } },
          document_parsing: { status: 'completed', durationMs: 220, retries: 0, observedOrder: 2, counts: { processedCandidates: 2, totalCandidates: 2, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 0 } },
          resume_extraction: { status: 'completed', durationMs: 1200, retries: 1, observedOrder: 3, counts: { processedCandidates: 2, totalCandidates: 2, inferenceCalls: 3, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 1100 } },
          jd_analysis: { status: 'completed', durationMs: 400, retries: 0, observedOrder: 4, counts: { processedCandidates: 2, totalCandidates: 2, inferenceCalls: 1, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 380 } },
          skill_matching: { status: 'running', durationMs: null, retries: 0, observedOrder: 5, counts: { processedCandidates: 1, totalCandidates: 2, inferenceCalls: 1, inferenceCacheHits: 1, profileCacheHits: 0, inferenceLatencyMs: 400 } },
        }}
        events={[
          { sequence: 1, type: 'agent_started', agent: 'supervisor', candidateId: null, durationMs: null, error: null },
          { sequence: 2, type: 'agent_completed', agent: 'document_parsing', candidateId: null, durationMs: 220, error: null },
          { sequence: 3, type: 'agent_retry', agent: 'resume_extraction', candidateId: 'cand_01', durationMs: null, error: null },
          { sequence: 4, type: 'agent_completed', agent: 'jd_analysis', candidateId: null, durationMs: 400, error: null },
          { sequence: 5, type: 'agent_progress', agent: 'skill_matching', candidateId: 'cand_01', durationMs: null, error: null },
        ]}
        streamStatus="connected"
        streamError={null}
        onSelectRankings={vi.fn()}
      />
    );

    const expectedNames = [
      'Document Parsing',
      'Resume Extraction',
      'JD Analysis',
      'Skill Normalisation',
      'Missing Information',
      'Evidence Verification',
      'Skill Matching',
      'Experience Analysis',
      'Ranking',
      'Report Generation',
      'Report Verification',
      'Supervisor',
    ];
    for (const name of expectedNames) {
      expect(screen.getAllByText(name).length).toBeGreaterThanOrEqual(1);
    }
    expect(screen.getByText(/5 agents observed so far/i)).toBeInTheDocument();
    expect(normalizeAgentId('job_description')).toBe('jd_analysis');
    expect(normalizeAgentId('skill_normalization')).toBe('skill_normalisation');
  });

  const sampleRankingsData = {
    evaluation: sampleEval,
    requirements: {
      mandatorySkills: [{ id: 'r1', text: 'Python', source: 'job_description', evidenceIds: ['je1'] }],
      preferredSkills: [{ id: 'r2', text: 'Kubernetes', source: 'job_description', evidenceIds: ['je2'] }],
      relevantExperience: { minimumMonths: 24, requirement: { id: 'r3', text: '2 yrs', source: 'job_description', evidenceIds: ['je3'] } },
      education: [],
      responsibilities: [],
      projectExpectations: [],
      evidence: [],
    },
    previousRequirements: {
      mandatorySkills: [{ id: 'r1', text: 'Python', source: 'job_description', evidenceIds: ['je1'] }],
      preferredSkills: [],
      relevantExperience: { minimumMonths: 36, requirement: { id: 'r3', text: '3 yrs', source: 'job_description', evidenceIds: ['je3'] } },
      education: [],
      responsibilities: [],
      projectExpectations: [],
      evidence: [],
    },
    weights: { ...DEFAULT_WEIGHTS },
    rankings: [
      {
        candidateId: 'cand_01',
        rank: 1,
        score: 91.5,
        matches: {
          skills: [
            { requirementId: 'r1', requiredSkill: 'Python', priority: 'mandatory', matchType: 'exact', candidateSkill: 'Python', evidenceIds: ['ev1'] },
            { requirementId: 'r2', requiredSkill: 'Kubernetes', priority: 'preferred', matchType: 'not_evidenced', candidateSkill: null, evidenceIds: [] },
          ],
          employment: [{ employmentId: 'emp1', relevance: 'relevant', creditedMonths: 60, requirementIds: ['r1'], evidenceIds: ['ev1'] }],
          relevantExperienceMonths: 60,
          projects: [],
          education: [],
        },
        breakdown: {
          mandatorySkills: { applicable: true, rawFraction: 1, effectiveWeight: 45, points: 45 },
          relevantExperience: { applicable: true, rawFraction: 1, effectiveWeight: 25, points: 25 },
          preferredSkills: { applicable: true, rawFraction: 0.5, effectiveWeight: 15, points: 7.5 },
          relevantProjects: { applicable: true, rawFraction: 0.9, effectiveWeight: 10, points: 9 },
          education: { applicable: true, rawFraction: 1, effectiveWeight: 5, points: 5 },
        },
      },
    ],
    previousRankings: [
      {
        candidateId: 'cand_01',
        rank: 2,
        score: 84.0,
        matches: { skills: [], employment: [], relevantExperienceMonths: 60, projects: [], education: [] },
        breakdown: {
          mandatorySkills: { applicable: true, rawFraction: 1, effectiveWeight: 45, points: 45 },
          relevantExperience: { applicable: true, rawFraction: 1, effectiveWeight: 25, points: 25 },
          preferredSkills: { applicable: true, rawFraction: 0, effectiveWeight: 15, points: 0 },
          relevantProjects: { applicable: true, rawFraction: 0.9, effectiveWeight: 10, points: 9 },
          education: { applicable: true, rawFraction: 1, effectiveWeight: 5, points: 5 },
        },
      },
    ],
    candidateFailures: [],
    changes: [
      {
        candidateId: 'cand_01',
        previousRank: 2,
        currentRank: 1,
        previousScore: 84.0,
        currentScore: 91.5,
        rankDelta: 1,
        scoreDelta: 7.5,
        reasons: [
          {
            category: 'relevantExperience',
            kind: 'requirement_changed',
            summary: 'Experience threshold lowered from 36 to 24 months.',
            candidateEvidenceIds: ['ev1'],
            previousRequirementIds: ['r3'],
            currentRequirementIds: ['r3'],
          },
        ],
      },
    ],
  };

  const sampleCandidates = {
    cand_01: {
      id: 'cand_01',
      documentId: 'doc_1',
      status: 'validated',
      error: null,
      profile: {
        candidateId: 'cand_01',
        name: 'Arjun Mehta',
        skills: [{ name: 'Python', evidenceIds: ['ev1'] }],
        employment: [{ id: 'emp1', employer: 'Kinetix', role: null, startDate: '2021-01', endDate: null, ongoing: true, durationMonths: 60, description: 'Built Python APIs.', skills: ['Python'], evidenceIds: ['ev1'] }],
        education: [{ qualification: 'B.Tech', fieldOfStudy: 'CS', institution: 'NIT', evidenceIds: ['ev1'] }],
        projects: [],
        certifications: [],
        evidence: [{ id: 'ev1', source: 'resume', page: 1, quote: 'Built Python APIs at Kinetix.' }],
        missingInformation: [{ field: 'employment[0].role', reason: 'not_stated', detail: 'Title omitted' }],
        validationIssues: [],
      },
    },
  };

  it('renders backend leaderboard rows and supports search', () => {
    render(
      <LeaderboardPanel
        rankingsData={sampleRankingsData}
        candidatesById={sampleCandidates}
        documentsById={{}}
        onSelectCandidate={vi.fn()}
        onExportAllPdf={vi.fn()}
        exportingPdf={false}
      />
    );

    expect(screen.getAllByText('Arjun Mehta').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('91.50').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getAllByText('1 flagged').length).toBeGreaterThanOrEqual(1);
  });

  it('renders candidate evidence excerpts and distinguishes missing info', () => {
    render(
      <CandidateDetailPanel
        rankedList={sampleRankingsData.rankings}
        selectedCandidateId="cand_01"
        onSelectCandidate={vi.fn()}
        candidate={sampleCandidates.cand_01}
        report={{
          evaluationId: 'eval_1',
          version: 2,
          candidateId: 'cand_01',
          ranking: sampleRankingsData.rankings[0],
          missingInformation: sampleCandidates.cand_01.profile.missingInformation,
          validationIssues: [],
          evidence: sampleCandidates.cand_01.profile.evidence,
          strengths: [{ summary: 'Verified Python.', evidenceIds: ['ev1'] }],
          recommendations: [],
          narrativeSource: 'codex',
          narrativeFailure: null,
          generatedAt: '2026-12-12T04:01:00Z',
        }}
        loading={false}
        error={null}
        onDownloadPdf={vi.fn()}
        downloadingPdf={false}
        evaluationId="eval_1"
        version={2}
      />
    );

    expect(screen.getByText(/Built Python APIs at Kinetix/i)).toBeInTheDocument();
    expect(screen.getByText('Page 1')).toBeInTheDocument();
    expect(screen.getByText('Kubernetes')).toBeInTheDocument();
  });

  it('displays side-by-side reranking diffs and movement reasons', () => {
    render(
      <DynamicRerankPanel
        evaluation={sampleEval}
        rerankJdState={{
          description: 'Revised JD',
          overrides: {
            mandatorySkills: [],
            preferredSkills: [],
            minimumRelevantMonths: 24,
            education: [],
            responsibilities: [],
            projectExpectations: [],
          },
          weights: { ...DEFAULT_WEIGHTS },
        }}
        onChangeRerankJd={vi.fn()}
        onTriggerRerank={vi.fn()}
        reranking={false}
        rerankError={null}
        rankingsData={sampleRankingsData}
        candidatesById={sampleCandidates}
        versionsHistory={[sampleEval]}
        selectedVersion={2}
        onSelectVersion={vi.fn()}
      />
    );

    expect(screen.getAllByText(/Experience threshold lowered from 36 to 24 months/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('#2 (84.00)')).toBeInTheDocument();
    expect(screen.getByText('#1 (91.50)')).toBeInTheDocument();
  });

  it('displays Not Evaluated when labelledAccuracy is null (never fabricates accuracy)', () => {
    render(
      <BenchmarkPanel
        evaluation={sampleEval}
        metrics={{
          evaluation: sampleEval,
          durationMs: 3200,
          counts: {
            processedCandidates: 2,
            totalCandidates: 2,
            inferenceCalls: 4,
            inferenceCacheHits: 1,
            profileCacheHits: 2,
            inferenceLatencyMs: 2800,
          },
          agents: [
            { agent: 'resume_extraction', status: 'completed', durationMs: 1200, counts: { processedCandidates: 2, totalCandidates: 2, inferenceCalls: 2, inferenceCacheHits: 0, profileCacheHits: 2, inferenceLatencyMs: 1000 } },
            { agent: 'job_description', status: 'completed', durationMs: 300, counts: { processedCandidates: 2, totalCandidates: 2, inferenceCalls: 1, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 250 } },
            { agent: 'validation', status: 'completed', durationMs: 40, counts: { processedCandidates: 2, totalCandidates: 2, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 0 } },
            { agent: 'skill_matching', status: 'completed', durationMs: 900, counts: { processedCandidates: 2, totalCandidates: 2, inferenceCalls: 1, inferenceCacheHits: 1, profileCacheHits: 0, inferenceLatencyMs: 800 } },
            { agent: 'ranking', status: 'completed', durationMs: 20, counts: { processedCandidates: 2, totalCandidates: 2, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 0 } },
            { agent: 'report', status: 'completed', durationMs: 740, counts: { processedCandidates: 2, totalCandidates: 2, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 750 } },
          ],
          labelledAccuracy: null,
        }}
        metricsLoading={false}
        metricsError={null}
        onRefreshMetrics={vi.fn()}
      />
    );

    const notEvaluatedLabels = screen.getAllByText('Not Evaluated');
    expect(notEvaluatedLabels.length).toBeGreaterThanOrEqual(7);
  });

  it('renders BenchmarkPanel cohort analytics when rankingsData is provided', () => {
    render(
      <BenchmarkPanel
        evaluation={sampleEval}
        metrics={{
          evaluation: sampleEval,
          durationMs: 3200,
          counts: {
            processedCandidates: 1,
            totalCandidates: 1,
            inferenceCalls: 4,
            inferenceCacheHits: 1,
            profileCacheHits: 2,
            inferenceLatencyMs: 2800,
          },
          agents: [
            { agent: 'resume_extraction', status: 'completed', durationMs: 1200, counts: { processedCandidates: 1, totalCandidates: 1, inferenceCalls: 2, inferenceCacheHits: 0, profileCacheHits: 2, inferenceLatencyMs: 1000 } },
          ],
          labelledAccuracy: null,
        }}
        rankingsData={sampleRankingsData}
        candidatesById={sampleCandidates}
        metricsLoading={false}
        metricsError={null}
        onRefreshMetrics={vi.fn()}
      />
    );

    expect(screen.getByText('91.5 / 100')).toBeInTheDocument();
    expect(screen.getByText(/Candidate Score Distribution/i)).toBeInTheDocument();
    expect(screen.getByText(/Skill Evidence Mix/i)).toBeInTheDocument();
    expect(screen.getAllByText(/50\.0%/)).toHaveLength(2);
  });

  it('keeps mock mode disabled by default for live backend integration', async () => {
    const { IS_MOCK_MODE } = await import('@/api/client');
    expect(IS_MOCK_MODE).toBe(false);
  });

  it('starts on the Hiregram-inspired landing page and flows into Intake & JD', () => {
    global.IntersectionObserver = class {
      observe() {}
      disconnect() {}
    };
    render(<App />);
    expect(screen.getByText(/fastlane/i)).toBeInTheDocument();
    const cta = screen.getByRole('button', { name: /Upload Resumes & Screen/i });
    fireEvent.click(cta);
    expect(screen.getByText(/^Resume Intake$/i)).toBeInTheDocument();
  });

  it('switches chapters in the LandingPage story showcase', () => {
    global.IntersectionObserver = class {
      observe() {}
      disconnect() {}
    };
    render(<App />);
    const verifyBtn = screen.getByRole('button', { name: /02 · Verify/i });
    fireEvent.click(verifyBtn);
    expect(screen.getByText(/separates true evidence/i)).toBeInTheDocument();
  });

  it('opens mobile navigation menu and switches views', () => {
    global.IntersectionObserver = class {
      observe() {}
      disconnect() {}
    };
    render(<App />);
    const menuBtn = screen.getByRole('button', { name: /Toggle navigation menu/i });
    fireEvent.click(menuBtn);
    const healthBtns = screen.getAllByRole('button', { name: /^Health$/i });
    fireEvent.click(healthBtns[healthBtns.length - 1]);
    expect(screen.getByText(/Codex CLI &/i)).toBeInTheDocument();
  });
});
