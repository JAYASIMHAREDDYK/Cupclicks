import React, { useMemo } from 'react';
import { BarChart3, CheckCircle2, Clock, Cpu, Database, RefreshCw, Trophy } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getAgentMetadata } from '@/api/contract';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CHART_TOOLTIP_STYLE, formatDurationMs, formatPercent } from '@/lib/utils';

const EVIDENCE_COLORS = {
  Verified: '#0f766e',
  Transferable: '#f59e0b',
  'Not Evidenced': '#e11d48',
};

export function BenchmarkPanel({
  evaluation,
  metrics,
  rankingsData = null,
  candidatesById = {},
  versionsHistory = [],
  selectedVersion = null,
  onSelectVersion = null,
  metricsLoading,
  metricsError,
  onRefreshMetrics,
}) {
  const accuracy = metrics?.labelledAccuracy;

  const accuracyMetrics = [
    { label: 'Extraction Field Accuracy', value: formatPercent(accuracy?.fieldAccuracy), raw: accuracy?.fieldAccuracy },
    { label: 'Skill Precision', value: formatPercent(accuracy?.skillPrecision), raw: accuracy?.skillPrecision },
    { label: 'Skill Recall', value: formatPercent(accuracy?.skillRecall), raw: accuracy?.skillRecall },
    { label: 'Skill F1 Score', value: formatPercent(accuracy?.skillF1), raw: accuracy?.skillF1 },
    {
      label: 'Ranking Correlation',
      value:
        accuracy?.rankingCorrelation !== null && accuracy?.rankingCorrelation !== undefined
          ? accuracy.rankingCorrelation.toFixed(3)
          : 'Not Evaluated',
      raw: null,
    },
    { label: 'Missing Info Detection (F1)', value: formatPercent(accuracy?.missingInformationF1), raw: accuracy?.missingInformationF1 },
    { label: 'Report Correctness', value: formatPercent(accuracy?.reportCorrectness), raw: accuracy?.reportCorrectness },
  ];

  const totalCacheHits =
    (metrics?.counts?.inferenceCacheHits || 0) + (metrics?.counts?.profileCacheHits || 0);
  const totalCalls = metrics?.counts?.inferenceCalls || 0;
  const inferenceLatencyMs = metrics?.counts?.inferenceLatencyMs || 0;
  const cacheEffectiveness =
    totalCalls + totalCacheHits > 0
      ? `${((totalCacheHits / (totalCalls + totalCacheHits)) * 100).toFixed(1)}%`
      : 'Not Evaluated';
  const avgCallLatency =
    totalCalls > 0 ? formatDurationMs(Math.round(inferenceLatencyMs / totalCalls)) : '—';

  const agentTelemetry = useMemo(() => {
    return (metrics?.agents || []).map((a) => {
      const meta = getAgentMetadata(a.agent);
      return {
        agent: meta.name,
        durationMs: a.durationMs ?? 0,
        inferenceLatencyMs: a.counts?.inferenceLatencyMs ?? 0,
        calls: a.counts?.inferenceCalls ?? 0,
        promptCache: a.counts?.inferenceCacheHits ?? 0,
        profileCache: a.counts?.profileCacheHits ?? 0,
      };
    });
  }, [metrics]);

  const rankedList = useMemo(() => rankingsData?.rankings || [], [rankingsData]);

  const cohortStats = useMemo(() => {
    if (rankedList.length === 0) return null;
    const scores = rankedList.map((r) => r.score);
    const mean = scores.reduce((sum, s) => sum + s, 0) / scores.length;
    const top = Math.max(...scores);
    const strong = scores.filter((s) => s >= 70).length;
    return { mean, top, strong, total: rankedList.length };
  }, [rankedList]);

  const candidateScoreData = useMemo(() => {
    return rankedList.slice(0, 15).map((r) => {
      const rawName = candidatesById?.[r.candidateId]?.profile?.name || r.candidateId;
      const shortName = rawName.length > 13 ? `${rawName.slice(0, 13)}…` : rawName;
      return {
        label: `#${r.rank} ${shortName}`,
        score: Number(r.score.toFixed(2)),
        Mandatory: Number((r.breakdown?.mandatorySkills?.points || 0).toFixed(2)),
        Experience: Number((r.breakdown?.relevantExperience?.points || 0).toFixed(2)),
        Preferred: Number((r.breakdown?.preferredSkills?.points || 0).toFixed(2)),
        Projects: Number((r.breakdown?.relevantProjects?.points || 0).toFixed(2)),
        Education: Number((r.breakdown?.education?.points || 0).toFixed(2)),
      };
    });
  }, [rankedList, candidatesById]);

  const categoryAttainmentData = useMemo(() => {
    if (rankedList.length === 0) return [];
    const cats = [
      { key: 'mandatorySkills', label: 'Mandatory' },
      { key: 'relevantExperience', label: 'Experience' },
      { key: 'preferredSkills', label: 'Preferred' },
      { key: 'relevantProjects', label: 'Projects' },
      { key: 'education', label: 'Education' },
    ];
    return cats.map((cat) => {
      const applicable = rankedList.filter((r) => r.breakdown?.[cat.key]?.applicable);
      const count = applicable.length || rankedList.length;
      const avgPoints =
        applicable.reduce((sum, r) => sum + (r.breakdown?.[cat.key]?.points || 0), 0) / count;
      const maxWeight = rankedList[0]?.breakdown?.[cat.key]?.effectiveWeight || 0;
      return {
        category: cat.label,
        avgPoints: Number(avgPoints.toFixed(2)),
        maxWeight: Number(maxWeight.toFixed(2)),
      };
    });
  }, [rankedList]);

  const skillEvidenceSummary = useMemo(() => {
    if (rankedList.length === 0) return [];
    let verified = 0;
    let transferable = 0;
    let notEvidenced = 0;
    for (const r of rankedList) {
      for (const s of r.matches?.skills || []) {
        if (['exact', 'alias', 'contextual'].includes(s.matchType)) verified += 1;
        else if (s.matchType === 'transferable') transferable += 1;
        else if (s.matchType === 'not_evidenced') notEvidenced += 1;
      }
    }
    const total = verified + transferable + notEvidenced;
    if (total === 0) return [];
    return [
      { name: 'Verified', value: verified, pct: ((verified / total) * 100).toFixed(1) },
      { name: 'Transferable', value: transferable, pct: ((transferable / total) * 100).toFixed(1) },
      { name: 'Not Evidenced', value: notEvidenced, pct: ((notEvidenced / total) * 100).toFixed(1) },
    ].filter((item) => item.value > 0);
  }, [rankedList]);

  const accuracyChartData = useMemo(() => {
    if (!accuracy) return [];
    return accuracyMetrics
      .filter((m) => m.raw !== null && m.raw !== undefined)
      .map((m) => ({
        metric: m.label.replace('Extraction ', '').replace(' Detection (F1)', ' F1'),
        pct: Number((m.raw * 100).toFixed(1)),
      }));
  }, [accuracy]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!evaluation) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-20 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-orange-200 bg-[#fff7ed]">
            <BarChart3 className="h-6 w-6 text-[#ea580c]" />
          </div>
          <h2 className="mt-4 font-serif text-2xl italic text-[#1c1917]">No Metrics Recorded Yet</h2>
          <p className="mt-2 max-w-md text-xs text-[#1c1917]/60">
            Run an evaluation in Intake &amp; JD to view live agent latencies, cache hit rates, score distributions, and ground-truth validation. Unmeasured accuracy metrics always display Not Evaluated.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#ea580c]">
            Observability &amp; Validation
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#1c1917]">
            Runtime Telemetry &amp;{' '}
            <span className="font-serif italic font-normal text-orange-700">Benchmark Analytics</span>
          </h1>
          <p className="mt-1 text-xs text-[#1c1917]/60">
            Measured telemetry for{' '}
            <span className="font-mono text-[#1c1917]">{evaluation.evaluationId}</span> (v{evaluation.version}). Every number reflects persisted backend measurements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {versionsHistory.length > 1 && onSelectVersion && (
            <div className="flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1">
              <span className="text-[11px] font-medium text-stone-500">Version:</span>
              {versionsHistory.map((v) => (
                <button
                  key={v.version}
                  type="button"
                  onClick={() => onSelectVersion(v.version)}
                  className={`rounded-full px-2.5 py-0.5 font-mono text-xs transition-colors ${
                    selectedVersion === v.version
                      ? 'hg-paper-pill font-semibold'
                      : 'text-stone-600 hover:bg-orange-50'
                  }`}
                >
                  v{v.version}
                </button>
              ))}
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={onRefreshMetrics}
            disabled={metricsLoading}
            className="w-full sm:w-auto"
          >
            <RefreshCw className={`h-4 w-4 ${metricsLoading ? 'animate-spin' : ''}`} />
            Refresh Metrics
          </Button>
        </div>
      </div>

      {metricsError && (
        <Alert variant="destructive">
          <AlertTitle>Metrics Unavailable</AlertTitle>
          <AlertDescription>{metricsError}</AlertDescription>
        </Alert>
      )}

      {/* Top Executive Telemetry Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          icon={Clock}
          label={evaluation.previousVersion ? 'Rerank Wall Time' : 'End-to-End Runtime'}
          value={
            metrics?.durationMs !== null && metrics?.durationMs !== undefined
              ? formatDurationMs(metrics.durationMs)
              : 'Not Evaluated'
          }
          sub={
            evaluation.previousVersion
              ? `Version ${evaluation.version} (from v${evaluation.previousVersion})`
              : `Version ${evaluation.version} · ${evaluation.status}`
          }
        />
        <MetricTile
          icon={Database}
          label="Cache Hit Rate"
          value={metrics ? cacheEffectiveness : 'Not Evaluated'}
          sub={
            metrics
              ? `${metrics.counts.inferenceCacheHits} prompt + ${metrics.counts.profileCacheHits} profile hits`
              : '—'
          }
        />
        <MetricTile
          icon={Cpu}
          label="LLM Inference Calls"
          value={metrics ? `${totalCalls} calls` : 'Not Evaluated'}
          sub={
            metrics
              ? `Total ${formatDurationMs(inferenceLatencyMs)} · Avg ${avgCallLatency}/call`
              : '—'
          }
        />
        <MetricTile
          icon={Trophy}
          label="Cohort Mean Score"
          value={cohortStats ? `${cohortStats.mean.toFixed(1)} / 100` : 'Pending'}
          sub={
            cohortStats
              ? `Top ${cohortStats.top.toFixed(1)} · ${cohortStats.strong}/${cohortStats.total} ≥ 70`
              : 'Available once ranking completes'
          }
        />
      </div>

      {/* Row 1: Agent Latency + Inference/Cache Charts */}
      {agentTelemetry.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Agent Wall Time vs. LLM Inference Latency</CardTitle>
              <CardDescription>
                Shows where time is spent across all {agentTelemetry.length} workflow agents (deterministic Python vs. LLM inference).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[360px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={agentTelemetry}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 6, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(217,179,140,0.28)" />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: '#57534e' }}
                      tickFormatter={(v) => formatDurationMs(v)}
                    />
                    <YAxis
                      type="category"
                      dataKey="agent"
                      width={142}
                      interval={0}
                      tick={{ fontSize: 11, fill: '#1c1917' }}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      formatter={(val) => formatDurationMs(val)}
                    />
                    <Legend verticalAlign="top" height={34} wrapperStyle={{ fontSize: 12, color: '#1c1917' }} />
                    <Bar
                      dataKey="durationMs"
                      name="Total Duration"
                      fill="#ea580c"
                      radius={[0, 4, 4, 0]}
                    />
                    <Bar
                      dataKey="inferenceLatencyMs"
                      name="LLM Inference"
                      fill="#f59e0b"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Inference Calls &amp; Cache Reuse by Agent</CardTitle>
              <CardDescription>
                Fresh LLM calls compared against prompt-hash cache hits and SQLite profile cache reuse.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[360px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={agentTelemetry}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 6, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(217,179,140,0.28)" />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#57534e' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="agent"
                      width={142}
                      interval={0}
                      tick={{ fontSize: 11, fill: '#1c1917' }}
                    />
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                    <Legend verticalAlign="top" height={34} wrapperStyle={{ fontSize: 12, color: '#1c1917' }} />
                    <Bar dataKey="calls" name="Fresh LLM Calls" stackId="io" fill="#0f766e" />
                    <Bar dataKey="promptCache" name="Prompt Cache" stackId="io" fill="#f59e0b" />
                    <Bar
                      dataKey="profileCache"
                      name="Profile Cache"
                      stackId="io"
                      fill="#fb923c"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Row 2: Cohort Score Spectrum + Evidence & Category Attainment */}
      {rankedList.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="text-sm">Candidate Score Distribution (0–100)</CardTitle>
              <CardDescription>
                Ranked score composition per candidate against the cohort mean ({cohortStats?.mean.toFixed(1)}).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={candidateScoreData} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(217,179,140,0.28)" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: '#57534e' }}
                      angle={-25}
                      textAnchor="end"
                      height={60}
                      interval={0}
                    />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#57534e' }} />
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(val) => `${Number(val).toFixed(1)} pts`} />
                    <Legend verticalAlign="top" height={34} wrapperStyle={{ fontSize: 11, color: '#1c1917' }} />
                    {cohortStats && (
                      <ReferenceLine
                        y={cohortStats.mean}
                        stroke="#1c1917"
                        strokeDasharray="4 4"
                        label={{
                          value: `Mean ${cohortStats.mean.toFixed(1)}`,
                          position: 'insideTopRight',
                          fill: '#1c1917',
                          fontSize: 10,
                        }}
                      />
                    )}
                    <Bar dataKey="Mandatory" stackId="pts" fill="#0f766e" />
                    <Bar dataKey="Experience" stackId="pts" fill="#ea580c" />
                    <Bar dataKey="Preferred" stackId="pts" fill="#f59e0b" />
                    <Bar dataKey="Projects" stackId="pts" fill="#fb923c" />
                    <Bar dataKey="Education" stackId="pts" fill="#a8a29e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle className="text-sm">Category Attainment</CardTitle>
              <CardDescription>
                Cohort average points earned vs. effective category weight.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryAttainmentData} margin={{ top: 8, right: 8, left: -12, bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(217,179,140,0.28)" />
                    <XAxis
                      dataKey="category"
                      tick={{ fontSize: 10, fill: '#57534e' }}
                      angle={-20}
                      textAnchor="end"
                      height={48}
                      interval={0}
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#57534e' }} />
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(val) => `${Number(val).toFixed(1)} pts`} />
                    <Legend verticalAlign="top" height={34} wrapperStyle={{ fontSize: 11, color: '#1c1917' }} />
                    <Bar dataKey="avgPoints" name="Cohort Avg" fill="#ea580c" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="maxWeight" name="Max Weight" fill="#fed7aa" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle className="text-sm">Skill Evidence Mix</CardTitle>
              <CardDescription>
                Verified matches vs. transferable &amp; un-evidenced checks across the batch.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {skillEvidenceSummary.length === 0 ? (
                <div className="flex h-64 items-center justify-center text-xs text-stone-500">
                  No skill match checks recorded.
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={skillEvidenceSummary}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={48}
                          outerRadius={78}
                          paddingAngle={3}
                        >
                          {skillEvidenceSummary.map((entry) => (
                            <Cell key={entry.name} fill={EVIDENCE_COLORS[entry.name] || '#78716c'} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={CHART_TOOLTIP_STYLE}
                          formatter={(val, name, props) => [`${val} checks (${props.payload.pct}%)`, name]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5">
                    {skillEvidenceSummary.map((item) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs"
                      >
                        <span className="flex items-center gap-2 font-medium text-[#1c1917]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: EVIDENCE_COLORS[item.name] || '#78716c' }}
                          />
                          {item.name}
                        </span>
                        <span className="font-mono text-[11px] text-stone-600">
                          {item.value} ({item.pct}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Ground-Truth Benchmark Section */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                Labelled Ground-Truth Accuracy
              </CardTitle>
              <CardDescription>
                {accuracy
                  ? `Measured on dataset: ${accuracy.labelledDataset} (${accuracy.candidateCount} labelled candidates)`
                  : 'Unmeasured on ad-hoc evaluations — run python -m backend.benchmark against datasets/ground_truth.json to populate.'}
              </CardDescription>
            </div>
            <Badge variant={accuracy ? 'success' : 'secondary'}>
              {accuracy ? 'Measured' : 'Not Evaluated'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {accuracyChartData.length > 0 && (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={accuracyChartData} margin={{ top: 8, right: 16, left: 0, bottom: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(217,179,140,0.28)" />
                  <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#57534e' }} interval={0} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#57534e' }} tickFormatter={(v) => `${v}%`} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(val) => `${val}%`} />
                  <Bar dataKey="pct" name="Measured Accuracy" fill="#0f766e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {accuracyMetrics.map((m) => (
              <div key={m.label} className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
                <div className="text-[11px] font-medium text-[#1c1917]/55">{m.label}</div>
                <div
                  className={`mt-1 font-mono text-lg font-bold ${
                    m.value === 'Not Evaluated' ? 'text-[#1c1917]/60' : 'text-[#0f766e]'
                  }`}
                >
                  {m.value}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function MetricTile({ icon: Icon, label, value, sub }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between text-xs font-medium text-[#1c1917]/55">
          <span>{label}</span>
          <Icon className="h-4 w-4 text-[#ea580c]" />
        </div>
        <div className="mt-1.5 font-mono text-xl font-bold text-[#1c1917]">{value}</div>
        <div className="mt-1 text-[11px] text-[#1c1917]/65">{sub}</div>
      </CardContent>
    </Card>
  );
}
