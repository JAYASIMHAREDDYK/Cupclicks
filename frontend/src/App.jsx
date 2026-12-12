import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient } from '@/api/client';
import { DEFAULT_WEIGHTS, normalizeAgentId, WORKFLOW_AGENTS } from '@/api/contract';
import { mapDiagnosticMessage } from '@/api/errors';
import { subscribeEvaluationStream } from '@/api/sse';
import { HealthDiagnosticsPanel } from '@/components/health/HealthDiagnosticsPanel';
import { JobDescriptionEditor } from '@/components/intake/JobDescriptionEditor';
import { ResumeUploadZone } from '@/components/intake/ResumeUploadZone';
import { LandingPage } from '@/components/landing/LandingPage';
import { TopStatusBar } from '@/components/layout/TopStatusBar';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

const MultiAgentWorkflowPanel = lazy(() =>
  import('@/components/workflow/MultiAgentWorkflowPanel').then((m) => ({
    default: m.MultiAgentWorkflowPanel,
  }))
);
const LeaderboardPanel = lazy(() =>
  import('@/components/leaderboard/LeaderboardPanel').then((m) => ({
    default: m.LeaderboardPanel,
  }))
);
const CandidateDetailPanel = lazy(() =>
  import('@/components/candidate/CandidateDetailPanel').then((m) => ({
    default: m.CandidateDetailPanel,
  }))
);
const DynamicRerankPanel = lazy(() =>
  import('@/components/rerank/DynamicRerankPanel').then((m) => ({
    default: m.DynamicRerankPanel,
  }))
);
const BenchmarkPanel = lazy(() =>
  import('@/components/benchmark/BenchmarkPanel').then((m) => ({
    default: m.BenchmarkPanel,
  }))
);

const SAMPLE_BENCHMARK_JD = `Senior Backend & Applied AI Platform Engineer
Location: Bengaluru / Hybrid

We are hiring a Senior Backend & Applied AI Platform Engineer to design and scale multi-agent document intelligence services.

Mandatory Requirements:
- 3+ years (36+ months) of production software engineering experience building backend services in Python and FastAPI.
- Production experience designing relational data models and queries in PostgreSQL.
- Hands-on experience containerizing services with Docker and building REST APIs.

Preferred Requirements:
- Experience orchestrating LLM workflows with LangGraph or LangChain.
- Familiarity with Kubernetes deployments, Redis caching, and CI/CD pipelines.
- Experience with sentence embeddings or semantic retrieval systems.

Project Expectations:
- Architected or delivered production API platforms, asynchronous task pipelines, or automated document/data processing workflows.

Education:
- Bachelor's degree in Computer Science, Software Engineering, or a closely related technical discipline.`;

function createInitialAgentStates() {
  const map = {};
  for (const agent of WORKFLOW_AGENTS) {
    map[agent.id] = {
      status: 'pending',
      durationMs: null,
      retries: 0,
      observedOrder: null,
      lastEventType: null,
      error: null,
      counts: {
        processedCandidates: 0,
        totalCandidates: 0,
        inferenceCalls: 0,
        inferenceCacheHits: 0,
        profileCacheHits: 0,
        inferenceLatencyMs: 0,
      },
    };
  }
  return map;
}

function createInitialJdState() {
  return {
    description: '',
    overrides: {
      mandatorySkills: [],
      preferredSkills: [],
      minimumRelevantMonths: null,
      education: [],
      responsibilities: [],
      projectExpectations: [],
    },
    weights: { ...DEFAULT_WEIGHTS },
  };
}

function buildOverridesPayload(overrides) {
  const out = {};
  if (overrides.mandatorySkills?.length > 0) out.mandatorySkills = overrides.mandatorySkills;
  if (overrides.preferredSkills?.length > 0) out.preferredSkills = overrides.preferredSkills;
  if (overrides.minimumRelevantMonths !== null && overrides.minimumRelevantMonths !== undefined) {
    out.minimumRelevantMonths = overrides.minimumRelevantMonths;
  }
  if (overrides.education?.length > 0) out.education = overrides.education;
  if (overrides.responsibilities?.length > 0) out.responsibilities = overrides.responsibilities;
  if (overrides.projectExpectations?.length > 0) out.projectExpectations = overrides.projectExpectations;
  return Object.keys(out).length > 0 ? out : undefined;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [activeTab, setActiveTabState] = useState('landing');

  const setActiveTab = useCallback((tab) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const [health, setHealth] = useState(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthNetworkError, setHealthNetworkError] = useState(null);

  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState(null);
  const [uploadedDocs, setUploadedDocs] = useState([]);
  const [jdState, setJdState] = useState(createInitialJdState);
  const [startingEval, setStartingEval] = useState(false);
  const [launchError, setLaunchError] = useState(null);

  const [evaluation, setEvaluation] = useState(null);
  const [versionsHistory, setVersionsHistory] = useState([]);
  const [selectedVersion, setSelectedVersion] = useState(1);
  const [agentStates, setAgentStates] = useState(createInitialAgentStates);
  const [events, setEvents] = useState([]);
  const [streamStatus, setStreamStatus] = useState('idle');
  const [streamError, setStreamError] = useState(null);
  const stopStreamRef = useRef(null);

  const [rankingsByVersion, setRankingsByVersion] = useState({});
  const [candidatesById, setCandidatesById] = useState({});
  const [reportsByKey, setReportsByKey] = useState({});
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);
  const [candidateLoading, setCandidateLoading] = useState(false);
  const [candidateError, setCandidateError] = useState(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [rerankJdState, setRerankJdState] = useState(createInitialJdState);
  const [reranking, setReranking] = useState(false);
  const [rerankError, setRerankError] = useState(null);

  const [metricsByVersion, setMetricsByVersion] = useState({});
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [metricsError, setMetricsError] = useState(null);

  const diagnostic = useMemo(
    () => mapDiagnosticMessage(health, healthNetworkError),
    [health, healthNetworkError]
  );

  const documentsById = useMemo(() => {
    const map = {};
    for (const d of uploadedDocs) map[d.id] = d;
    return map;
  }, [uploadedDocs]);

  const checkHealth = useCallback(async (checkInference = false) => {
    setHealthLoading(true);
    setHealthNetworkError(null);
    try {
      const res = await apiClient.getHealth({ checkInference });
      setHealth(res);
    } catch (err) {
      setHealthNetworkError(err);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth(false);
    return () => {
      stopStreamRef.current?.();
    };
  }, [checkHealth]);

  const loadCompletedResults = useCallback(async (evalId, version) => {
    try {
      const rankingsRes = await apiClient.getRankings(evalId, { version });
      setRankingsByVersion((prev) => ({ ...prev, [version]: rankingsRes }));
      setEvaluation(rankingsRes.evaluation);

      const candidateIds = rankingsRes.rankings.map((r) => r.candidateId);
      if (candidateIds.length > 0) {
        setSelectedCandidateId((curr) => curr || candidateIds[0]);
      }

      await Promise.allSettled(
        candidateIds.map(async (cid) => {
          const cand = await apiClient.getCandidate(cid);
          setCandidatesById((prev) => ({ ...prev, [cid]: cand }));
        })
      );

      const metricsRes = await apiClient.getMetrics(evalId, { version });
      setMetricsByVersion((prev) => ({ ...prev, [version]: metricsRes }));

      if (Array.isArray(metricsRes?.agents)) {
        setAgentStates((prev) => {
          const next = { ...prev };
          metricsRes.agents.forEach((row, idx) => {
            const cid = normalizeAgentId(row.agent);
            if (!cid) return;
            const existing = next[cid] || {};
            next[cid] = {
              ...existing,
              status: row.status || existing.status || 'pending',
              durationMs: row.durationMs ?? existing.durationMs ?? null,
              observedOrder: existing.observedOrder ?? (row.status !== 'pending' ? idx + 1 : null),
              counts: row.counts || existing.counts,
            };
          });
          return next;
        });
      }
    } catch (err) {
      setStreamError(err.message);
    }
  }, []);

  const attachStream = useCallback(
    (evalObj) => {
      stopStreamRef.current?.();
      setAgentStates(createInitialAgentStates());
      setEvents([]);
      setStreamError(null);

      stopStreamRef.current = subscribeEvaluationStream({
        evaluationId: evalObj.evaluationId,
        version: evalObj.version,
        onStatusChange: setStreamStatus,
        onError: (err) => setStreamError(err.message),
        onEvent: (evt) => {
          setEvents((prev) => [...prev, evt]);

          if (evt.agent) {
            const agentId = normalizeAgentId(evt.agent);
            if (agentId) {
              setAgentStates((prev) => {
                const current = prev[agentId] || {
                  status: 'pending',
                  durationMs: null,
                  retries: 0,
                  observedOrder: null,
                  lastEventType: null,
                  error: null,
                  counts: {
                    processedCandidates: 0,
                    totalCandidates: 0,
                    inferenceCalls: 0,
                    inferenceCacheHits: 0,
                    profileCacheHits: 0,
                    inferenceLatencyMs: 0,
                  },
                };
                let nextStatus = current.status || 'pending';
                if (evt.type === 'agent_started' || evt.type === 'agent_progress') nextStatus = 'running';
                if (evt.type === 'agent_completed' || evt.type === 'agent_cache_hit') nextStatus = 'completed';
                if (evt.type === 'agent_failed') nextStatus = 'failed';
                const maxObserved = Object.values(prev).reduce(
                  (m, item) => Math.max(m, item?.observedOrder || 0),
                  0
                );
                return {
                  ...prev,
                  [agentId]: {
                    status: nextStatus,
                    durationMs: evt.durationMs ?? current.durationMs,
                    retries: evt.type === 'agent_retry' ? (current.retries || 0) + 1 : current.retries || 0,
                    observedOrder: current.observedOrder ?? maxObserved + 1,
                    lastEventType: evt.type,
                    error: evt.error || current.error,
                    counts: evt.counts || current.counts,
                  },
                };
              });
            }
          }

          if (evt.type === 'evaluation_completed') {
            setEvaluation((prev) => (prev ? { ...prev, status: 'completed', finishedAt: evt.at } : prev));
            setVersionsHistory((prev) =>
              prev.map((v) =>
                v.version === evt.version ? { ...v, status: 'completed', finishedAt: evt.at } : v
              )
            );
          }
          if (evt.type === 'evaluation_failed') {
            setEvaluation((prev) =>
              prev ? { ...prev, status: 'failed', error: evt.error || prev.error } : prev
            );
          }
        },
        onComplete: (terminalEvt) => {
          if (terminalEvt.type === 'evaluation_completed') {
            loadCompletedResults(terminalEvt.evaluationId, terminalEvt.version);
          }
        },
      });
    },
    [loadCompletedResults]
  );

  const handleStartEvaluation = async () => {
    setLaunchError(null);
    setUploadError(null);
    setStartingEval(true);

    try {
      let docs = uploadedDocs;
      if (docs.length === 0 || docs.length !== files.length) {
        setUploading(true);
        setUploadProgress(0);
        const uploadRes = await apiClient.uploadResumes(
          files.map((f) => f.file),
          { onProgress: setUploadProgress }
        );
        docs = uploadRes.documents;
        setUploadedDocs(docs);
        setUploading(false);
      }

      const job = await apiClient.createJob({
        description: jdState.description,
        overrides: buildOverridesPayload(jdState.overrides),
        weights: jdState.weights,
      });

      const evalVersion = await apiClient.createEvaluation({
        jobId: job.id,
        documentIds: docs.map((d) => d.id),
      });

      setEvaluation(evalVersion);
      setVersionsHistory([evalVersion]);
      setSelectedVersion(evalVersion.version);
      setRerankJdState(JSON.parse(JSON.stringify(jdState)));
      setRankingsByVersion({});
      setMetricsByVersion({});
      setActiveTab('workflow');
      attachStream(evalVersion);
    } catch (err) {
      setUploading(false);
      setLaunchError(err.message || 'Failed to launch evaluation.');
    } finally {
      setStartingEval(false);
    }
  };

  const handleSelectCandidate = useCallback(
    async (candidateId) => {
      setSelectedCandidateId(candidateId);
      setActiveTab('candidate');
      if (!evaluation) return;

      const reportKey = `${evaluation.evaluationId}:${selectedVersion}:${candidateId}`;
      setCandidateLoading(true);
      setCandidateError(null);

      try {
        const [candRes, reportRes] = await Promise.all([
          apiClient.getCandidate(candidateId),
          apiClient.getCandidateReport(evaluation.evaluationId, candidateId, { version: selectedVersion }),
        ]);
        setCandidatesById((prev) => ({ ...prev, [candidateId]: candRes }));
        setReportsByKey((prev) => ({ ...prev, [reportKey]: reportRes }));
      } catch (err) {
        setCandidateError(err.message);
      } finally {
        setCandidateLoading(false);
      }
    },
    [evaluation, selectedVersion]
  );

  const handleTriggerRerank = async () => {
    if (!evaluation) return;
    setRerankError(null);
    setReranking(true);
    try {
      const baseVersion = versionsHistory[versionsHistory.length - 1]?.version || evaluation.version;
      const nextEval = await apiClient.rerankEvaluation(evaluation.evaluationId, {
        baseVersion,
        description: rerankJdState.description,
        overrides: buildOverridesPayload(rerankJdState.overrides) || {},
        weights: rerankJdState.weights,
      });
      setEvaluation(nextEval);
      setVersionsHistory((prev) => [...prev, nextEval]);
      setSelectedVersion(nextEval.version);
      setActiveTab('workflow');
      attachStream(nextEval);
    } catch (err) {
      setRerankError(err.message);
    } finally {
      setReranking(false);
    }
  };

  const handleExportPdf = async (candidateId = undefined) => {
    if (!evaluation) return;
    setExportingPdf(true);
    try {
      const { blob, filename } = await apiClient.downloadExportPdf(evaluation.evaluationId, {
        version: selectedVersion,
        candidateId,
      });
      triggerBlobDownload(blob, filename);
    } catch (err) {
      setLaunchError(err.message);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleRefreshMetrics = async () => {
    if (!evaluation) return;
    setMetricsLoading(true);
    setMetricsError(null);
    try {
      const res = await apiClient.getMetrics(evaluation.evaluationId, { version: selectedVersion });
      setMetricsByVersion((prev) => ({ ...prev, [selectedVersion]: res }));
    } catch (err) {
      setMetricsError(err.message);
    } finally {
      setMetricsLoading(false);
    }
  };

  const latestProgress = useMemo(() => {
    const runningOrDone = events.filter((e) => e.counts);
    const last = runningOrDone[runningOrDone.length - 1];
    return {
      processed: last?.counts?.processedCandidates || 0,
      total: last?.counts?.totalCandidates || evaluation?.documentIds?.length || 0,
    };
  }, [events, evaluation]);

  const currentRankings = rankingsByVersion[selectedVersion] || null;
  const currentMetrics = metricsByVersion[selectedVersion] || null;
  const currentReport =
    evaluation && selectedCandidateId
      ? reportsByKey[`${evaluation.evaluationId}:${selectedVersion}:${selectedCandidateId}`] || null
      : null;

  return (
    <div className="flex min-h-screen flex-col text-[#1c1917]">
      <TopStatusBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        candidateCount={files.length}
        evaluationVersion={selectedVersion && evaluation ? selectedVersion : null}
        workflowStatus={evaluation?.status || 'idle'}
        diagnostic={diagnostic}
        health={health}
        healthLoading={healthLoading}
        onRefreshHealth={checkHealth}
        onOpenHealthTab={() => setActiveTab('health')}
        evaluation={evaluation}
        streamStatus={streamStatus}
        processedCount={latestProgress.processed}
        totalCount={latestProgress.total}
        onCancelStream={() => stopStreamRef.current?.()}
      />

      {activeTab === 'landing' ? (
        <main className="flex-1">
          <LandingPage
            onNavigate={setActiveTab}
            onRunProbe={() => checkHealth(false)}
            diagnostic={diagnostic}
          />
        </main>
      ) : (
      <main className="mx-auto w-full max-w-[1260px] flex-1 px-3.5 py-5 sm:px-5 sm:py-8">
        <Suspense
          fallback={
            <div className="hg-glass rounded-2xl p-8 text-center text-xs text-stone-500">
              Loading module...
            </div>
          }
        >
        {launchError && (
          <Alert variant="destructive" className="mb-6">
            <AlertTitle>Evaluation Request Error</AlertTitle>
            <AlertDescription>{launchError}</AlertDescription>
          </Alert>
        )}

        {activeTab === 'intake' && (
          <div className="space-y-6">
            <div className="py-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-orange-700">
                Multi-Agent Resume Intelligence
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-[#1c1917] sm:text-4xl">
                Screen resumes with evidence,{' '}
                <span className="relative inline-block font-serif italic font-normal text-[#1c1917]">
                  <span className="relative z-10">like never before.</span>
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-[0.08em] -z-0 h-[0.24em] rounded-full bg-gradient-to-r from-[#fef08a] to-[#fed7aa]"
                  />
                </span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-stone-600">
                Upload 1–20 candidate resumes and configure job requirements to run 12 specialised LangGraph &amp; Codex CLI agents—surfacing verified quotes, missing information, and reproducible rankings.
              </p>
            </div>

            <ResumeUploadZone
              files={files}
              onFilesChange={(next) => {
                setFiles(next);
                setUploadedDocs([]);
              }}
              uploadProgress={uploadProgress}
              uploading={uploading}
              uploadedDocuments={uploadedDocs}
              uploadError={uploadError}
              disabled={startingEval}
            />

            <JobDescriptionEditor
              jdState={jdState}
              onChange={setJdState}
              onStartEvaluation={handleStartEvaluation}
              canStart={files.length >= 1 && jdState.description.trim().length > 0}
              submitting={startingEval}
              onLoadSampleJd={() =>
                setJdState((prev) => ({
                  ...prev,
                  description: SAMPLE_BENCHMARK_JD,
                  overrides: {
                    ...prev.overrides,
                    mandatorySkills: ['Python', 'FastAPI', 'PostgreSQL', 'Docker', 'REST APIs'],
                    preferredSkills: ['LangGraph', 'Kubernetes', 'Redis', 'Sentence Transformers'],
                    minimumRelevantMonths: 36,
                    education: ['Bachelor of Science in Computer Science'],
                  },
                }))
              }
            />
          </div>
        )}

        {activeTab === 'workflow' && (
          <MultiAgentWorkflowPanel
            evaluation={evaluation}
            agentStates={agentStates}
            events={events}
            streamStatus={streamStatus}
            streamError={streamError}
            onSelectRankings={() => setActiveTab('leaderboard')}
          />
        )}

        {activeTab === 'leaderboard' && (
          <LeaderboardPanel
            rankingsData={currentRankings}
            candidatesById={candidatesById}
            documentsById={documentsById}
            onSelectCandidate={handleSelectCandidate}
            onExportAllPdf={() => handleExportPdf(undefined)}
            exportingPdf={exportingPdf}
          />
        )}

        {activeTab === 'candidate' && (
          <CandidateDetailPanel
            rankedList={currentRankings?.rankings || []}
            selectedCandidateId={selectedCandidateId}
            onSelectCandidate={handleSelectCandidate}
            candidate={selectedCandidateId ? candidatesById[selectedCandidateId] : null}
            candidatesById={candidatesById}
            report={currentReport}
            loading={candidateLoading}
            error={candidateError}
            onDownloadPdf={(cid) => handleExportPdf(cid)}
            downloadingPdf={exportingPdf}
            evaluationId={evaluation?.evaluationId}
            version={selectedVersion}
          />
        )}

        {activeTab === 'rerank' && (
          <DynamicRerankPanel
            evaluation={evaluation}
            rerankJdState={rerankJdState}
            onChangeRerankJd={setRerankJdState}
            onTriggerRerank={handleTriggerRerank}
            reranking={reranking}
            rerankError={rerankError}
            rankingsData={currentRankings}
            candidatesById={candidatesById}
            versionsHistory={versionsHistory}
            selectedVersion={selectedVersion}
            onSelectVersion={(v) => {
              setSelectedVersion(v);
              if (evaluation && !rankingsByVersion[v]) {
                loadCompletedResults(evaluation.evaluationId, v);
              }
            }}
          />
        )}

        {activeTab === 'benchmark' && (
          <BenchmarkPanel
            evaluation={evaluation}
            metrics={currentMetrics}
            rankingsData={currentRankings}
            candidatesById={candidatesById}
            versionsHistory={versionsHistory}
            selectedVersion={selectedVersion}
            onSelectVersion={(v) => {
              setSelectedVersion(v);
              if (evaluation && !rankingsByVersion[v]) {
                loadCompletedResults(evaluation.evaluationId, v);
              }
            }}
            metricsLoading={metricsLoading}
            metricsError={metricsError}
            onRefreshMetrics={handleRefreshMetrics}
          />
        )}

        {activeTab === 'health' && (
          <HealthDiagnosticsPanel
            health={health}
            diagnostic={diagnostic}
            healthLoading={healthLoading}
            networkError={healthNetworkError}
            onCheckHealth={checkHealth}
            evaluation={evaluation}
            processedCount={latestProgress.processed}
            totalCount={latestProgress.total}
          />
        )}
        </Suspense>
      </main>
      )}

      <footer className="border-t border-stone-200 bg-white/80 py-5 text-center text-[11px] text-stone-500">
        <span>hiregraph ai · evidence-backed decision support · hiring decisions remain with people</span>
      </footer>
    </div>
  );
}
