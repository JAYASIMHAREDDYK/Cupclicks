import React from 'react';
import { BarChart3, Clock, Cpu, Database, RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WORKFLOW_AGENTS } from '@/api/contract';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDurationMs, formatPercent } from '@/lib/utils';

const DARK_TOOLTIP_STYLE = {
  backgroundColor: '#0a1020',
  border: '1px solid rgba(255,255,255,0.16)',
  borderRadius: '12px',
  color: '#f1f5fb',
  fontSize: '12px',
};

export function BenchmarkPanel({
  evaluation,
  metrics,
  metricsLoading,
  metricsError,
  onRefreshMetrics,
}) {
  const accuracy = metrics?.labelledAccuracy;

  const accuracyMetrics = [
    { label: 'Extraction Field Accuracy', value: formatPercent(accuracy?.fieldAccuracy) },
    { label: 'Skill Precision', value: formatPercent(accuracy?.skillPrecision) },
    { label: 'Skill Recall', value: formatPercent(accuracy?.skillRecall) },
    { label: 'Skill F1 Score', value: formatPercent(accuracy?.skillF1) },
    {
      label: 'Ranking Correlation',
      value:
        accuracy?.rankingCorrelation !== null && accuracy?.rankingCorrelation !== undefined
          ? accuracy.rankingCorrelation.toFixed(3)
          : 'Not Evaluated',
    },
    { label: 'Missing Info Detection (F1)', value: formatPercent(accuracy?.missingInformationF1) },
    { label: 'Report Correctness', value: formatPercent(accuracy?.reportCorrectness) },
  ];

  const totalCacheHits =
    (metrics?.counts?.inferenceCacheHits || 0) + (metrics?.counts?.profileCacheHits || 0);
  const totalCalls = metrics?.counts?.inferenceCalls || 0;
  const cacheEffectiveness =
    totalCalls + totalCacheHits > 0
      ? `${((totalCacheHits / (totalCalls + totalCacheHits)) * 100).toFixed(1)}%`
      : 'Not Evaluated';

  const latencyData = (metrics?.agents || []).map((a) => {
    const meta = WORKFLOW_AGENTS.find((w) => w.id === a.agent);
    return {
      agent: meta ? meta.name.replace(' Agent', '') : a.agent,
      durationMs: a.durationMs ?? 0,
      inferenceLatencyMs: a.counts?.inferenceLatencyMs ?? 0,
    };
  });

  if (!evaluation) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-20 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/[0.04]">
            <BarChart3 className="h-6 w-6 text-[#f1f5fb]/50" />
          </div>
          <h2 className="mt-4 font-serif text-2xl italic text-[#f1f5fb]">Not Evaluated</h2>
          <p className="mt-2 max-w-md text-xs text-[#f1f5fb]/60">
            No evaluation has been run yet. Accuracy and runtime performance metrics strictly display observed backend measurements—never fabricated numbers.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#38bdf8]">
            Empirical Validation
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#f1f5fb]">
            Ground-Truth <span className="font-serif italic font-normal text-[#bae6fd]">Benchmark & Telemetry</span>
          </h1>
          <p className="mt-1 text-xs text-[#f1f5fb]/60">
            Observed telemetry from <code className="font-mono">GET /api/evaluations/{evaluation.evaluationId}/metrics</code>. Unmeasured scores display <span className="font-semibold text-[#f1f5fb]">Not Evaluated</span>.
          </p>
        </div>

        <Button type="button" variant="outline" onClick={onRefreshMetrics} disabled={metricsLoading}>
          <RefreshCw className={`h-4 w-4 ${metricsLoading ? 'animate-spin' : ''}`} />
          Refresh Metrics
        </Button>
      </div>

      {metricsError && (
        <Alert variant="destructive">
          <AlertTitle>Metrics Unavailable</AlertTitle>
          <AlertDescription>{metricsError}</AlertDescription>
        </Alert>
      )}

      {!accuracy && (
        <Alert variant="info">
          <AlertTitle>Ground-Truth Accuracy: Not Evaluated</AlertTitle>
          <AlertDescription>
            The backend returned <code className="font-mono">labelledAccuracy: null</code> for this evaluation. Run an evaluation scored against <code className="font-mono">datasets/ground_truth.json</code> to record measured accuracy.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm">Labelled Ground-Truth Accuracy</CardTitle>
              <CardDescription>
                {accuracy
                  ? `Dataset: ${accuracy.labelledDataset} (${accuracy.candidateCount} candidates)`
                  : 'Status: Not Evaluated'}
              </CardDescription>
            </div>
            <Badge variant={accuracy ? 'success' : 'secondary'}>
              {accuracy ? 'Measured' : 'Not Evaluated'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {accuracyMetrics.map((m) => (
              <div key={m.label} className="rounded-xl border border-sky-200/12 bg-white/[0.03] p-3.5">
                <div className="text-[11px] font-medium text-[#f1f5fb]/55">{m.label}</div>
                <div
                  className={`mt-1 font-mono text-lg font-bold ${
                    m.value === 'Not Evaluated' ? 'text-[#f1f5fb]/40' : 'text-[#2dd4bf]'
                  }`}
                >
                  {m.value}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          icon={Cpu}
          label="Codex Inference Calls"
          value={metrics ? String(totalCalls) : 'Not Evaluated'}
          sub="Real subprocess attempts (incl. retries)"
        />
        <MetricTile
          icon={Database}
          label="Cache Effectiveness"
          value={metrics ? cacheEffectiveness : 'Not Evaluated'}
          sub={
            metrics
              ? `${metrics.counts.inferenceCacheHits} prompt + ${metrics.counts.profileCacheHits} profile hits`
              : '—'
          }
        />
        <MetricTile
          icon={Clock}
          label="Total Inference Latency"
          value={metrics ? formatDurationMs(metrics.counts.inferenceLatencyMs) : 'Not Evaluated'}
          sub="Cumulative Codex CLI execution"
        />
        <MetricTile
          icon={RefreshCw}
          label={evaluation.previousVersion ? 'Reranking Duration' : 'Evaluation Duration'}
          value={
            metrics?.durationMs !== null && metrics?.durationMs !== undefined
              ? formatDurationMs(metrics.durationMs)
              : 'Not Evaluated'
          }
          sub={evaluation.previousVersion ? `Version ${evaluation.version} rerank` : `Version ${evaluation.version}`}
        />
      </div>

      {latencyData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Agent Execution Latency Breakdown (ms)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={latencyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(226,235,248,0.08)" />
                  <XAxis dataKey="agent" tick={{ fontSize: 11, fill: 'rgba(226,235,248,0.65)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'rgba(226,235,248,0.65)' }} />
                  <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
                  <Bar dataKey="durationMs" name="Total Agent Duration (ms)" fill="#7dd3fc" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="inferenceLatencyMs" name="Codex Inference Latency (ms)" fill="#c4b5fd" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function MetricTile({ icon: Icon, label, value, sub }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between text-xs font-medium text-[#f1f5fb]/55">
          <span>{label}</span>
          <Icon className="h-4 w-4 text-[#f1f5fb]/40" />
        </div>
        <div className="mt-1.5 font-mono text-xl font-bold text-[#f1f5fb]">{value}</div>
        <div className="mt-1 text-[11px] text-[#f1f5fb]/45">{sub}</div>
      </CardContent>
    </Card>
  );
}
