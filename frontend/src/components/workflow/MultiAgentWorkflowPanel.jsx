import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Loader2,
  RotateCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { WORKFLOW_AGENTS } from '@/api/contract';
import { formatRuntimeFailure } from '@/api/errors';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { cn, formatDurationMs } from '@/lib/utils';

const STATUS_STYLES = {
  pending: {
    border: 'border-stone-200 bg-white/80',
    badge: 'secondary',
    label: 'Pending',
    icon: Clock,
    iconClass: 'text-[#1c1917]/65',
  },
  running: {
    border: 'border-orange-400 bg-[#fef9c3]/70 ring-2 ring-orange-300/50',
    badge: 'info',
    label: 'Running',
    icon: Loader2,
    iconClass: 'animate-spin text-orange-700',
  },
  completed: {
    border: 'border-emerald-300 bg-emerald-50/80',
    badge: 'success',
    label: 'Completed',
    icon: CheckCircle2,
    iconClass: 'text-emerald-700',
  },
  failed: {
    border: 'border-rose-300 bg-rose-50/90',
    badge: 'destructive',
    label: 'Failed',
    icon: XCircle,
    iconClass: 'text-rose-700',
  },
  skipped: {
    border: 'border-stone-200 bg-white/80',
    badge: 'outline',
    label: 'Skipped',
    icon: Clock,
    iconClass: 'text-[#1c1917]/60',
  },
};

export function MultiAgentWorkflowPanel({
  evaluation,
  agentStates,
  events,
  streamStatus,
  streamError,
  onSelectRankings,
}) {
  const [selectedAgentId, setSelectedAgentId] = useState('resume_extraction');

  const totals = useMemo(() => {
    let codexCalls = 0;
    let cacheHits = 0;
    let profileHits = 0;
    let retries = 0;

    for (const agent of WORKFLOW_AGENTS) {
      const s = agentStates[agent.id];
      if (!s) continue;
      codexCalls += s.counts?.inferenceCalls || 0;
      cacheHits += s.counts?.inferenceCacheHits || 0;
      profileHits += s.counts?.profileCacheHits || 0;
      retries += s.retries || 0;
    }
    return { codexCalls, cacheHits, profileHits, retries };
  }, [agentStates]);

  const selectedMeta = WORKFLOW_AGENTS.find((a) => a.id === selectedAgentId) || WORKFLOW_AGENTS[0];
  const selectedRuntime = agentStates[selectedMeta.id] || {
    status: 'pending',
    durationMs: null,
    retries: 0,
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

  const workflowErrors = useMemo(
    () =>
      events
        .filter((e) => e.error)
        .map((e) => ({ seq: e.sequence, agent: e.agent, at: e.at, ...formatRuntimeFailure(e.error) })),
    [events]
  );

  if (!evaluation) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-20 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-orange-200 bg-[#fff7ed]">
            <Cpu className="h-6 w-6 text-[#1c1917]/50" />
          </div>
          <h2 className="mt-4 font-serif text-2xl italic text-[#1c1917]">No Active Workflow Execution</h2>
          <p className="mt-2 max-w-md text-xs text-[#1c1917]/60">
            Upload a resume batch and submit a job description in Intake & JD to stream real LangGraph and OpenAI Codex CLI execution events.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#ea580c]">
            LangGraph Orchestration
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#1c1917]">
            Six-Agent <span className="font-serif italic font-normal text-orange-700">Execution Stream</span>
          </h1>
          <p className="mt-1 text-xs text-[#1c1917]/60">
            Real-time SSE telemetry for <span className="font-mono text-[#1c1917]">{evaluation.evaluationId}</span> (v{evaluation.version}). Hidden model reasoning is never exposed.
          </p>
        </div>

        {evaluation.status === 'completed' && (
          <Button type="button" onClick={onSelectRankings}>
            View Candidate Leaderboard
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      {/* Summary Telemetry Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <TelemetryTile label="Stream State" value={streamStatus.toUpperCase()} sub={`Eval: ${evaluation.status}`} />
        <TelemetryTile label="Codex Inference Calls" value={totals.codexCalls} sub="Subprocess attempts" />
        <TelemetryTile label="Inference Cache Hits" value={totals.cacheHits} sub="Deduplicated prompts" />
        <TelemetryTile label="Profile Cache Hits" value={totals.profileHits} sub="Reused doc hashes" />
        <TelemetryTile label="Validation Retries" value={totals.retries} sub="Bounded 1x/candidate" />
      </div>

      {streamError && (
        <Alert variant="destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <AlertTitle>SSE Stream Alert</AlertTitle>
            <AlertDescription>{streamError}</AlertDescription>
          </div>
        </Alert>
      )}

      {workflowErrors.length > 0 && (
        <Alert variant="destructive">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <AlertTitle>Runtime & Inference Errors Observed</AlertTitle>
            <AlertDescription>
              <ul className="mt-1 space-y-1">
                {workflowErrors.map((err) => (
                  <li key={err.seq} className="text-xs">
                    <span className="font-mono font-semibold">[{err.agent || 'evaluation'} · {err.code}]</span>{' '}
                    {err.title}: {err.message}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </div>
        </Alert>
      )}

      {/* Interactive LangGraph Topology */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm">LangGraph Dependency Graph</CardTitle>
              <CardDescription>
                Parallel Extraction & JD Analysis → Validation (with conditional retry) → Skill Matching → Deterministic Ranking → Report Synthesis
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="codex">Codex Inference Agent</Badge>
              <Badge variant="deterministic">Deterministic Python Agent</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 lg:grid-cols-5">
            <div className="space-y-3 lg:col-span-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1c1917]/65">
                Parallel Entry
              </div>
              <AgentNodeCard
                meta={WORKFLOW_AGENTS[0]}
                runtime={agentStates.resume_extraction}
                selected={selectedAgentId === 'resume_extraction'}
                onClick={() => setSelectedAgentId('resume_extraction')}
              />
              <AgentNodeCard
                meta={WORKFLOW_AGENTS[1]}
                runtime={agentStates.job_description}
                selected={selectedAgentId === 'job_description'}
                onClick={() => setSelectedAgentId('job_description')}
              />
            </div>

            <div className="flex flex-col justify-center space-y-2 lg:col-span-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1c1917]/65">
                Join & Retry Gate
              </div>
              <AgentNodeCard
                meta={WORKFLOW_AGENTS[2]}
                runtime={agentStates.validation}
                selected={selectedAgentId === 'validation'}
                onClick={() => setSelectedAgentId('validation')}
              />
              <div className="flex items-center gap-1.5 rounded-xl border border-dashed border-amber-300 bg-[#fefce8] px-2.5 py-1.5 text-[11px] text-amber-800">
                <RotateCw className="h-3 w-3 shrink-0" />
                <span>
                  Conditional retry → Extraction ({agentStates.resume_extraction?.retries || 0} triggered)
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-center space-y-2 lg:col-span-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1c1917]/65">
                Contextual Matching
              </div>
              <AgentNodeCard
                meta={WORKFLOW_AGENTS[3]}
                runtime={agentStates.skill_matching}
                selected={selectedAgentId === 'skill_matching'}
                onClick={() => setSelectedAgentId('skill_matching')}
              />
            </div>

            <div className="flex flex-col justify-center space-y-2 lg:col-span-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1c1917]/65">
                Immutable Scoring
              </div>
              <AgentNodeCard
                meta={WORKFLOW_AGENTS[4]}
                runtime={agentStates.ranking}
                selected={selectedAgentId === 'ranking'}
                onClick={() => setSelectedAgentId('ranking')}
              />
            </div>

            <div className="flex flex-col justify-center space-y-2 lg:col-span-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1c1917]/65">
                Evidence Synthesis
              </div>
              <AgentNodeCard
                meta={WORKFLOW_AGENTS[5]}
                runtime={agentStates.report}
                selected={selectedAgentId === 'report'}
                onClick={() => setSelectedAgentId('report')}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Inspector + Live Event Log */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm">{selectedMeta.name}</CardTitle>
              <Badge variant={selectedMeta.kind === 'codex_inference' ? 'codex' : 'deterministic'}>
                {selectedMeta.kind === 'codex_inference' ? 'Codex Inference' : 'Deterministic Python'}
              </Badge>
            </div>
            <CardDescription>{selectedMeta.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5">
              <div>
                <div className="text-[11px] text-[#1c1917]/50">Execution Status</div>
                <div className="mt-0.5 font-semibold capitalize text-[#1c1917]">{selectedRuntime.status}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#1c1917]/50">Duration</div>
                <div className="mt-0.5 font-mono font-semibold text-[#ea580c]">
                  {formatDurationMs(selectedRuntime.durationMs)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#1c1917]/50">Candidates Processed</div>
                <div className="mt-0.5 font-mono">
                  {selectedRuntime.counts?.processedCandidates || 0} /{' '}
                  {selectedRuntime.counts?.totalCandidates || 0}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#1c1917]/50">Codex Calls / Cache Hits</div>
                <div className="mt-0.5 font-mono">
                  {selectedRuntime.counts?.inferenceCalls || 0} calls ·{' '}
                  {(selectedRuntime.counts?.inferenceCacheHits || 0) +
                    (selectedRuntime.counts?.profileCacheHits || 0)}{' '}
                  cached
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#1c1917]/50">Retries</div>
                <div className="mt-0.5 font-mono">{selectedRuntime.retries || 0}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#1c1917]/50">Inference Latency</div>
                <div className="mt-0.5 font-mono">
                  {formatDurationMs(selectedRuntime.counts?.inferenceLatencyMs)}
                </div>
              </div>
            </div>

            {selectedRuntime.error && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-rose-800">
                <div className="font-mono text-[11px] font-semibold">
                  Error: {selectedRuntime.error.code}
                </div>
                <div className="mt-1">{selectedRuntime.error.message}</div>
              </div>
            )}
          </CardContent>
        </Card>

            <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-sm">Persisted Workflow Event Log (SSE)</CardTitle>
            <CardDescription>
              Ordered sequence stream from <code className="font-mono text-[11px]">event: workflow</code>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-stone-200 bg-[#fff8ed] p-3 font-mono text-[11px] text-[#1c1917]/85">
              {events.length === 0 ? (
                <div className="text-[#1c1917]/65">Waiting for backend workflow events...</div>
              ) : (
                events.map((evt) => (
                  <div key={evt.sequence} className="flex items-start gap-2 border-b border-white/[0.06] pb-1 last:border-0">
                    <span className="shrink-0 text-[#1c1917]/60">#{evt.sequence}</span>
                    <span className="shrink-0 text-orange-700">{evt.type}</span>
                    <span className="text-[#1c1917]/80">
                      {evt.agent || 'evaluation'}
                      {evt.candidateId ? ` (${evt.candidateId})` : ''}
                      {evt.durationMs !== null ? ` · ${evt.durationMs}ms` : ''}
                    </span>
                    {evt.error && (
                      <span className="text-rose-700">[{evt.error.code}]</span>
                    )}
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function AgentNodeCard({ meta, runtime, selected, onClick }) {
  const status = runtime?.status || 'pending';
  const style = STATUS_STYLES[status] || STATUS_STYLES.pending;
  const Icon = style.icon;
  const processed = runtime?.counts?.processedCandidates || 0;
  const total = runtime?.counts?.totalCandidates || 0;
  const pct = total > 0 ? Math.round((processed / total) * 100) : 0;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'w-full rounded-2xl border p-3 text-left transition-all hover:border-orange-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400',
        style.border,
        selected && 'ring-2 ring-orange-400'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Icon className={cn('h-4 w-4 shrink-0', style.iconClass)} />
          <span className="text-xs font-semibold text-[#1c1917]">{meta.name}</span>
        </div>
        <Badge variant={style.badge} className="text-[10px]">
          {style.label}
        </Badge>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge
          variant={meta.kind === 'codex_inference' ? 'codex' : 'deterministic'}
          className="text-[10px]"
        >
          {meta.kind === 'codex_inference' ? (
            <>
              <Cpu className="h-2.5 w-2.5" /> Codex
            </>
          ) : (
            <>
              <ShieldCheck className="h-2.5 w-2.5" /> Deterministic
            </>
          )}
        </Badge>
        {runtime?.durationMs !== null && runtime?.durationMs !== undefined && (
          <span className="font-mono text-[10px] text-[#1c1917]/55">
            {formatDurationMs(runtime.durationMs)}
          </span>
        )}
      </div>

      {total > 0 && (
        <div className="mt-2 space-y-1">
          <div className="flex justify-between font-mono text-[10px] text-[#1c1917]/55">
            <span>
              {processed}/{total}
            </span>
            <span>
              <Database className="mr-0.5 inline h-2.5 w-2.5" />
              {(runtime?.counts?.inferenceCacheHits || 0) + (runtime?.counts?.profileCacheHits || 0)} hit
            </span>
          </div>
          <Progress value={pct} className="h-1.5" />
        </div>
      )}
    </button>
  );
}

function TelemetryTile({ label, value, sub }) {
  return (
    <Card>
      <CardContent className="p-3.5">
        <div className="text-[11px] font-medium text-[#1c1917]/55">{label}</div>
        <div className="mt-1 font-mono text-lg font-bold text-[#1c1917]">{value}</div>
        <div className="text-[11px] text-[#1c1917]/65">{sub}</div>
      </CardContent>
    </Card>
  );
}
