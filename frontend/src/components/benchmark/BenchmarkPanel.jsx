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
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <BarChart3 className="h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-semibold text-slate-800">Not Evaluated</h2>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            No evaluation has been run yet. Accuracy and runtime performance metrics strictly display observed backend measurements—never fabricated numbers.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Ground-Truth Benchmark & Runtime Metrics
          </h1>
          <p className="text-sm text-muted-foreground">
            Observed telemetry from <code className="font-mono text-xs">GET /api/evaluations/{evaluation.evaluationId}/metrics</code>. Unmeasured scores display <span className="font-semibold">Not Evaluated</span>.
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

      {/* Labelled Accuracy Grid */}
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
              <div key={m.label} className="rounded-lg border bg-slate-50/70 p-3.5">
                <div className="text-[11px] font-medium text-muted-foreground">{m.label}</div>
                <div
                  className={`mt-1 font-mono text-lg font-bold ${
                    m.value === 'Not Evaluated' ? 'text-slate-400' : 'text-slate-900'
                  }`}
                >
                  {m.value}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Runtime & Codex Telemetry */}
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

      {/* Per-agent Latency Chart */}
      {latencyData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Agent Execution Latency Breakdown (ms)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={latencyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="agent" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="durationMs" name="Total Agent Duration (ms)" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="inferenceLatencyMs" name="Codex Inference Latency (ms)" fill="#6366f1" radius={[4, 4, 0, 0]} />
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
        <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>{label}</span>
          <Icon className="h-4 w-4 text-slate-400" />
        </div>
        <div className="mt-1.5 font-mono text-xl font-bold text-slate-900">{value}</div>
        <div className="mt-1 text-[11px] text-slate-500">{sub}</div>
      </CardContent>
    </Card>
  );
}
