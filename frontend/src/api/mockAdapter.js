// Contract-compatible isolated mock adapter for development when Jay's backend is offline.
// Strictly gated by VITE_MOCK_MODE=true and NEVER active in production mode.

const state = {
  docs: [],
  jobs: {},
  evaluations: {},
  candidates: {},
  reports: {},
};

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

export const mockApi = {
  async getHealth({ checkInference }) {
    await delay(120);
    return {
      status: checkInference ? 'ok' : 'degraded',
      cliInstalled: true,
      cliVersion: '0.1.0-mock',
      authenticated: true,
      inference: checkInference ? 'passed' : 'not_checked',
      configuredModel: null,
      inferenceLatencyMs: checkInference ? 412 : null,
      checkedAt: new Date().toISOString(),
      error: null,
    };
  },

  async uploadResumes(files, { onProgress } = {}) {
    onProgress?.(35);
    await delay(150);
    onProgress?.(100);
    const createdAt = new Date().toISOString();
    const docs = files.map((file, idx) => {
      const id = `doc_${Date.now()}_${idx + 1}`;
      const record = { id, filename: file.name, createdAt };
      state.docs.push(record);
      state.candidates[id] = buildMockCandidate(id, file.name, idx);
      return record;
    });
    return { documents: docs };
  },

  async createJob(payload) {
    await delay(100);
    const id = `job_${Date.now()}`;
    const job = {
      id,
      description: payload.description,
      overrides: payload.overrides || {},
      weights: {
        mandatorySkills: payload.weights?.mandatorySkills ?? 45,
        relevantExperience: payload.weights?.relevantExperience ?? 25,
        preferredSkills: payload.weights?.preferredSkills ?? 15,
        relevantProjects: payload.weights?.relevantProjects ?? 10,
        education: payload.weights?.education ?? 5,
      },
      createdAt: new Date().toISOString(),
    };
    state.jobs[id] = job;
    return job;
  },

  async createEvaluation(payload) {
    await delay(100);
    const evaluationId = `eval_${Date.now()}`;
    const evalVersion = {
      evaluationId,
      jobId: payload.jobId,
      version: 1,
      previousVersion: null,
      status: 'running',
      documentIds: payload.documentIds,
      scoringDate: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
      finishedAt: null,
      error: null,
    };
    state.evaluations[evaluationId] = {
      versions: { 1: evalVersion },
      latestVersion: 1,
    };
    return evalVersion;
  },

  subscribeEvaluationStream({ evaluationId, version = 1, onEvent, onStatusChange, onComplete }) {
    let cancelled = false;
    onStatusChange?.('connected');
    const evStore = state.evaluations[evaluationId];
    const total = evStore?.versions[version]?.documentIds?.length || 15;
    const isRerank = version > 1;

    const agentSequence = [
      { agent: 'supervisor', type: 'agent_started', durationMs: 40, calls: 0, cacheHits: 0, profileHits: 0, latency: 0 },
      { agent: 'document_parsing', type: 'agent_completed', durationMs: 210, calls: 0, cacheHits: 0, profileHits: isRerank ? total : 0, latency: 0 },
      { agent: 'resume_extraction', type: isRerank ? 'agent_cache_hit' : 'agent_completed', durationMs: isRerank ? 45 : 1420, calls: isRerank ? 0 : total, cacheHits: 0, profileHits: isRerank ? total : 0, latency: isRerank ? 0 : 1280 },
      { agent: 'jd_analysis', type: 'agent_completed', durationMs: 390, calls: 1, cacheHits: 0, profileHits: 0, latency: 360 },
      { agent: 'skill_normalisation', type: 'agent_completed', durationMs: 55, calls: 0, cacheHits: 0, profileHits: 0, latency: 0 },
      { agent: 'missing_information', type: 'agent_completed', durationMs: 48, calls: 0, cacheHits: 0, profileHits: 0, latency: 0 },
      { agent: 'evidence_verification', type: 'agent_completed', durationMs: 240, calls: 2, cacheHits: 0, profileHits: 0, latency: 210 },
      { agent: 'skill_matching', type: 'agent_completed', durationMs: 980, calls: total, cacheHits: isRerank ? 4 : 0, profileHits: 0, latency: 870 },
      { agent: 'experience_analysis', type: 'agent_completed', durationMs: 430, calls: total, cacheHits: isRerank ? 2 : 0, profileHits: 0, latency: 390 },
      { agent: 'ranking', type: 'agent_completed', durationMs: 28, calls: 0, cacheHits: 0, profileHits: 0, latency: 0 },
      { agent: 'report_generation', type: 'agent_completed', durationMs: 840, calls: total, cacheHits: 0, profileHits: 0, latency: 720 },
      { agent: 'report_verification', type: 'agent_completed', durationMs: 36, calls: 0, cacheHits: 0, profileHits: 0, latency: 0 },
      { agent: 'supervisor', type: 'agent_completed', durationMs: 110, calls: 0, cacheHits: 0, profileHits: 0, latency: 0 },
    ];

    const events = [
      {
        sequence: 1,
        evaluationId,
        version,
        at: new Date().toISOString(),
        type: 'evaluation_started',
        agent: null,
        candidateId: null,
        durationMs: null,
        counts: { processedCandidates: 0, totalCandidates: total, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 0 },
        error: null,
      },
      ...agentSequence.map((step, idx) => ({
        sequence: idx + 2,
        evaluationId,
        version,
        at: new Date().toISOString(),
        type: step.type,
        agent: step.agent,
        candidateId: null,
        durationMs: step.durationMs,
        counts: {
          processedCandidates: step.type === 'agent_started' ? 0 : total,
          totalCandidates: total,
          inferenceCalls: step.calls,
          inferenceCacheHits: step.cacheHits,
          profileCacheHits: step.profileHits,
          inferenceLatencyMs: step.latency,
        },
        error: null,
      })),
      {
        sequence: agentSequence.length + 2,
        evaluationId,
        version,
        at: new Date().toISOString(),
        type: 'evaluation_completed',
        agent: null,
        candidateId: null,
        durationMs: isRerank ? 2950 : 4827,
        counts: { processedCandidates: total, totalCandidates: total, inferenceCalls: isRerank ? total * 3 + 1 : total * 4 + 3, inferenceCacheHits: isRerank ? 6 : 0, profileCacheHits: isRerank ? total : 0, inferenceLatencyMs: isRerank ? 2550 : 3830 },
        error: null,
      },
    ];

    (async () => {
      for (const evt of events) {
        if (cancelled) return;
        await delay(220);
        if (cancelled) return;
        onEvent?.(evt);
        if (evt.type === 'evaluation_completed') {
          if (evStore?.versions[version]) {
            evStore.versions[version].status = 'completed';
            evStore.versions[version].finishedAt = new Date().toISOString();
          }
          onStatusChange?.('completed');
          onComplete?.(evt);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  },

  async getRankings(evaluationId, { version = 1 } = {}) {
    await delay(100);
    const evStore = state.evaluations[evaluationId];
    const evalObj = evStore?.versions[version] || {
      evaluationId,
      jobId: 'job_mock',
      version,
      previousVersion: version > 1 ? version - 1 : null,
      status: 'completed',
      documentIds: Object.keys(state.candidates),
      scoringDate: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      error: null,
    };
    const job = state.jobs[evalObj.jobId] || {
      weights: { mandatorySkills: 45, relevantExperience: 25, preferredSkills: 15, relevantProjects: 10, education: 5 },
    };
    const ids = evalObj.documentIds || [];
    const rankings = ids.map((id, i) => {
      const score = Math.max(15, Number((92 - i * 5.4 - (version > 1 ? (i % 2 === 0 ? -4.2 : 3.1) : 0)).toFixed(2)));
      return {
        candidateId: id,
        rank: i + 1,
        score,
        matches: {
          skills: [
            { requirementId: 'req_1', requiredSkill: 'Python', priority: 'mandatory', matchType: i < 10 ? 'exact' : 'not_evidenced', candidateSkill: i < 10 ? 'Python' : null, evidenceIds: i < 10 ? [`ev_${id}_1`] : [] },
            { requirementId: 'req_2', requiredSkill: 'FastAPI', priority: 'mandatory', matchType: i < 8 ? 'alias' : 'transferable', candidateSkill: i < 8 ? 'FastAPI' : 'Flask', evidenceIds: [`ev_${id}_1`] },
            { requirementId: 'req_3', requiredSkill: 'Kubernetes', priority: 'preferred', matchType: i % 2 === 0 ? 'exact' : 'not_evidenced', candidateSkill: i % 2 === 0 ? 'Kubernetes' : null, evidenceIds: i % 2 === 0 ? [`ev_${id}_2`] : [] },
          ],
          employment: [
            { employmentId: `emp_${id}_1`, relevance: i < 9 ? 'relevant' : 'irrelevant', creditedMonths: i < 9 ? 48 : 0, requirementIds: ['req_1'], evidenceIds: [`ev_${id}_1`] },
          ],
          relevantExperienceMonths: i < 11 ? Math.max(0, 60 - i * 4) : null,
          projects: [{ requirementId: 'proj_1', status: i < 7 ? 'verified' : 'not_evidenced', evidenceIds: i < 7 ? [`ev_${id}_2`] : [] }],
          education: [{ requirementId: 'edu_1', status: 'verified', evidenceIds: [`ev_${id}_3`] }],
        },
        breakdown: {
          mandatorySkills: { applicable: true, rawFraction: Math.max(0.2, 1 - i * 0.06), effectiveWeight: job.weights.mandatorySkills, points: Number((job.weights.mandatorySkills * Math.max(0.2, 1 - i * 0.06)).toFixed(2)) },
          relevantExperience: { applicable: true, rawFraction: Math.max(0.15, 0.95 - i * 0.06), effectiveWeight: job.weights.relevantExperience, points: Number((job.weights.relevantExperience * Math.max(0.15, 0.95 - i * 0.06)).toFixed(2)) },
          preferredSkills: { applicable: true, rawFraction: i % 2 === 0 ? 0.85 : 0.4, effectiveWeight: job.weights.preferredSkills, points: Number((job.weights.preferredSkills * (i % 2 === 0 ? 0.85 : 0.4)).toFixed(2)) },
          relevantProjects: { applicable: true, rawFraction: i < 7 ? 0.9 : 0.3, effectiveWeight: job.weights.relevantProjects, points: Number((job.weights.relevantProjects * (i < 7 ? 0.9 : 0.3)).toFixed(2)) },
          education: { applicable: true, rawFraction: 1, effectiveWeight: job.weights.education, points: job.weights.education },
        },
      };
    });
    return {
      evaluation: evalObj,
      requirements: {
        mandatorySkills: [{ id: 'req_1', text: 'Python', source: 'job_description', evidenceIds: ['jd_ev_1'] }, { id: 'req_2', text: 'FastAPI', source: 'job_description', evidenceIds: ['jd_ev_2'] }],
        preferredSkills: [{ id: 'req_3', text: 'Kubernetes', source: 'job_description', evidenceIds: ['jd_ev_3'] }],
        relevantExperience: { minimumMonths: 36, requirement: { id: 'req_exp', text: '3+ years backend engineering', source: 'job_description', evidenceIds: ['jd_ev_4'] } },
        education: [{ id: 'edu_1', text: 'B.S. Computer Science or equivalent', source: 'job_description', evidenceIds: ['jd_ev_5'] }],
        responsibilities: [],
        projectExpectations: [{ id: 'proj_1', text: 'Production API & data pipelines', source: 'job_description', evidenceIds: ['jd_ev_6'] }],
        evidence: [{ id: 'jd_ev_1', source: 'job_description', page: null, quote: 'Strong Python and FastAPI production backend experience required.' }],
      },
      weights: job.weights,
      rankings,
      candidateFailures: [],
      previousRankings: version > 1 ? rankings.map((r, i) => ({ ...r, rank: i + 1, score: r.score - 2 })) : null,
      previousRequirements: null,
      changes: version > 1 ? rankings.map((r, i) => ({
        candidateId: r.candidateId,
        previousRank: i + 1,
        currentRank: r.rank,
        previousScore: Number((r.score - 2).toFixed(2)),
        currentScore: r.score,
        rankDelta: 0,
        scoreDelta: 2,
        reasons: [{ category: 'preferredSkills', kind: 'weight_changed', summary: 'Updated requirement weights applied in isolated mock mode.', candidateEvidenceIds: [`ev_${r.candidateId}_1`], previousRequirementIds: ['req_3'], currentRequirementIds: ['req_3'] }],
      })) : [],
    };
  },

  async getCandidate(candidateId) {
    await delay(80);
    return state.candidates[candidateId] || buildMockCandidate(candidateId, `${candidateId}.pdf`, 0);
  },

  async getCandidateReport(evaluationId, candidateId, { version = 1 } = {}) {
    await delay(100);
    const rankingsRes = await this.getRankings(evaluationId, { version });
    const ranking = rankingsRes.rankings.find((r) => r.candidateId === candidateId) || rankingsRes.rankings[0];
    const cand = await this.getCandidate(candidateId);
    return {
      evaluationId,
      version,
      candidateId,
      ranking,
      missingInformation: cand.profile?.missingInformation || [],
      validationIssues: cand.profile?.validationIssues || [],
      evidence: cand.profile?.evidence || [],
      strengths: [{ summary: 'Verified production backend delivery with cited Python evidence.', evidenceIds: [`ev_${candidateId}_1`] }],
      recommendations: [{ summary: 'Confirm Kubernetes operational depth during technical screen.', requirementIds: ['req_3'], evidenceIds: [`ev_${candidateId}_2`] }],
      narrativeSource: 'codex',
      narrativeFailure: null,
      generatedAt: new Date().toISOString(),
    };
  },

  async rerankEvaluation(evaluationId, payload) {
    await delay(120);
    const evStore = state.evaluations[evaluationId];
    const nextVersion = (evStore?.latestVersion || 1) + 1;
    const base = evStore?.versions[payload.baseVersion];
    const nextEval = {
      evaluationId,
      jobId: base?.jobId || 'job_mock',
      version: nextVersion,
      previousVersion: payload.baseVersion,
      status: 'running',
      documentIds: base?.documentIds || Object.keys(state.candidates),
      scoringDate: base?.scoringDate || new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
      finishedAt: null,
      error: null,
    };
    if (evStore) {
      evStore.versions[nextVersion] = nextEval;
      evStore.latestVersion = nextVersion;
    }
    return nextEval;
  },

  async getMetrics(evaluationId, { version = 1 } = {}) {
    await delay(80);
    const evStore = state.evaluations[evaluationId];
    const evalObj = evStore?.versions[version] || {
      evaluationId,
      jobId: 'job_mock',
      version,
      previousVersion: null,
      status: 'completed',
      documentIds: Object.keys(state.candidates),
      scoringDate: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      error: null,
    };
    return {
      evaluation: evalObj,
      durationMs: 4252,
      counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 31, inferenceCacheHits: version > 1 ? 4 : 0, profileCacheHits: version > 1 ? evalObj.documentIds.length : 0, inferenceLatencyMs: 3640 },
      agents: [
        { agent: 'document_parsing', status: 'completed', durationMs: 210, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: version > 1 ? evalObj.documentIds.length : 0, inferenceLatencyMs: 0 } },
        { agent: 'resume_extraction', status: 'completed', durationMs: 1420, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 15, inferenceCacheHits: 0, profileCacheHits: version > 1 ? 15 : 0, inferenceLatencyMs: 1280 } },
        { agent: 'jd_analysis', status: 'completed', durationMs: 390, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 1, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 360 } },
        { agent: 'skill_normalisation', status: 'completed', durationMs: 55, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 0 } },
        { agent: 'missing_information', status: 'completed', durationMs: 48, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 0 } },
        { agent: 'evidence_verification', status: 'completed', durationMs: 240, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 2, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 210 } },
        { agent: 'skill_matching', status: 'completed', durationMs: 980, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 15, inferenceCacheHits: 4, profileCacheHits: 0, inferenceLatencyMs: 870 } },
        { agent: 'experience_analysis', status: 'completed', durationMs: 430, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 15, inferenceCacheHits: 2, profileCacheHits: 0, inferenceLatencyMs: 390 } },
        { agent: 'ranking', status: 'completed', durationMs: 28, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 0 } },
        { agent: 'report_generation', status: 'completed', durationMs: 840, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 15, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 720 } },
        { agent: 'report_verification', status: 'completed', durationMs: 36, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 0 } },
        { agent: 'supervisor', status: 'completed', durationMs: 110, counts: { processedCandidates: evalObj.documentIds.length, totalCandidates: evalObj.documentIds.length, inferenceCalls: 0, inferenceCacheHits: 0, profileCacheHits: 0, inferenceLatencyMs: 0 } },
      ],
      labelledAccuracy: null,
    };
  },

  async downloadExportPdf(evaluationId, { candidateId } = {}) {
    const content = `%PDF-1.4\n% Mock Export for ${evaluationId} ${candidateId || 'all'}\n`;
    return {
      blob: new Blob([content], { type: 'application/pdf' }),
      filename: candidateId ? `hiregraph-${evaluationId}-${candidateId}.pdf` : `hiregraph-${evaluationId}.pdf`,
    };
  },
};

function buildMockCandidate(id, filename, idx) {
  const cleanName = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  return {
    id,
    documentId: id,
    status: 'validated',
    error: null,
    profile: {
      candidateId: id,
      name: cleanName || `Candidate ${idx + 1}`,
      skills: [
        { name: 'Python', evidenceIds: [`ev_${id}_1`] },
        { name: 'FastAPI', evidenceIds: [`ev_${id}_1`] },
      ],
      employment: [
        {
          id: `emp_${id}_1`,
          employer: 'Northstar Systems',
          role: 'Backend Software Engineer',
          startDate: '2021-03',
          endDate: null,
          ongoing: true,
          durationMonths: 48,
          description: 'Built Python and FastAPI microservices.',
          skills: ['Python', 'FastAPI'],
          evidenceIds: [`ev_${id}_1`],
        },
      ],
      education: [{ qualification: 'B.S.', fieldOfStudy: 'Computer Science', institution: 'State University', evidenceIds: [`ev_${id}_3`] }],
      projects: [{ id: `proj_${id}_1`, name: 'Distributed Screening Pipeline', description: 'Built async ingestion service.', skills: ['Python'], evidenceIds: [`ev_${id}_2`] }],
      certifications: [],
      evidence: [
        { id: `ev_${id}_1`, source: 'resume', page: 1, quote: 'Backend Software Engineer at Northstar Systems (2021-03 – Present). Built Python and FastAPI microservices.' },
        { id: `ev_${id}_2`, source: 'resume', page: 1, quote: 'Project: Distributed Screening Pipeline using Python and Kubernetes.' },
        { id: `ev_${id}_3`, source: 'resume', page: 2, quote: 'B.S. in Computer Science, State University.' },
      ],
      missingInformation: idx >= 10 ? [{ field: 'employment.dates', reason: 'not_stated', detail: 'Employment end dates were not specified.' }] : [],
      validationIssues: [],
    },
  };
}
