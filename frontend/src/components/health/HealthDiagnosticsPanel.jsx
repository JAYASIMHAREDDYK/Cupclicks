import React from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  KeyRound,
  RefreshCw,
  ServerCrash,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { formatDurationMs } from '@/lib/utils';

export function HealthDiagnosticsPanel({
  health,
  diagnostic,
  healthLoading,
  networkError,
  onCheckHealth,
  evaluation,
  processedCount,
  totalCount,
}) {
  const progressPct = totalCount > 0 ? Math.round((processedCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#ea580c]">
            Runtime Diagnostics
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#1c1917]">
            Codex CLI & <span className="font-serif italic font-normal text-orange-700">Inference Health</span>
          </h1>
          <p className="mt-1 text-xs text-[#1c1917]/60">
            Live diagnostics from <code className="font-mono">GET /api/health</code>. All Codex CLI authentication remains strictly on the backend host.
          </p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => onCheckHealth(false)}
            disabled={healthLoading}
            className="w-full sm:w-auto"
          >
            <RefreshCw className={`h-4 w-4 ${healthLoading ? 'animate-spin' : ''}`} />
            Quick Status Check
          </Button>
          <Button
            type="button"
            onClick={() => onCheckHealth(true)}
            disabled={healthLoading}
            className="w-full sm:w-auto"
          >
            <Activity className="h-4 w-4" />
            Run Live Inference Probe
          </Button>
        </div>
      </div>

      <Alert variant={diagnostic.severity}>
        {diagnostic.category === 'ready' ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        ) : (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        )}
        <div>
          <AlertTitle>{diagnostic.title}</AlertTitle>
          <AlertDescription>
            <p>{diagnostic.description}</p>
            {diagnostic.actionableHint && (
              <p className="mt-1 font-medium">Next step: {diagnostic.actionableHint}</p>
            )}
          </AlertDescription>
        </div>
      </Alert>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatusCard
          icon={ServerCrash}
          label="Backend Connectivity"
          value={networkError ? 'Disconnected' : 'Connected'}
          badgeVariant={networkError ? 'destructive' : 'success'}
          detail={health?.checkedAt ? `Checked ${new Date(health.checkedAt).toLocaleTimeString()}` : 'No response received'}
        />
        <StatusCard
          icon={Terminal}
          label="Codex CLI Availability"
          value={health ? (health.cliInstalled ? 'Installed' : 'Not Installed') : 'Unknown'}
          badgeVariant={health?.cliInstalled ? 'success' : 'destructive'}
          detail={health?.cliVersion ? `Version ${health.cliVersion}` : 'Binary not detected'}
        />
        <StatusCard
          icon={KeyRound}
          label="Host Authentication"
          value={
            health?.authenticated === true
              ? 'Authenticated'
              : health?.authenticated === false
              ? 'Auth Required'
              : 'Unknown'
          }
          badgeVariant={
            health?.authenticated === true
              ? 'success'
              : health?.authenticated === false
              ? 'warning'
              : 'secondary'
          }
          detail="Host-side Codex subscription only (zero frontend credentials)"
        />
        <StatusCard
          icon={Cpu}
          label="Inference Readiness"
          value={
            health?.inference === 'passed'
              ? 'Passed'
              : health?.inference === 'failed'
              ? 'Unavailable'
              : 'Not Checked'
          }
          badgeVariant={
            health?.inference === 'passed'
              ? 'success'
              : health?.inference === 'failed'
              ? 'destructive'
              : 'info'
          }
          detail={
            [
              health?.inferenceLatencyMs !== null && health?.inferenceLatencyMs !== undefined
                ? `Probe: ${formatDurationMs(health.inferenceLatencyMs)}`
                : null,
              health?.configuredModel ? health.configuredModel : 'Authenticated CLI default',
            ]
              .filter(Boolean)
              .join(' · ')
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              Security & Host Authentication Boundary
            </CardTitle>
            <CardDescription>
              Aligned with HireGraph AI inference isolation rules
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-[#1c1917]/70">
            <p>
              • This dashboard never collects ChatGPT passwords, OpenAI API keys, or Codex session tokens.
            </p>
            <p>
              • Inference subprocesses run exclusively on the backend host inside isolated temporary directories with read-only sandboxing.
            </p>
            <p>
              • If authentication expires or subscription limits trigger, the backend surfaces the exact diagnostic code (
              <code className="font-mono">authentication_failed</code>, <code className="font-mono">rate_limited</code>,{' '}
              <code className="font-mono">timeout</code>) and only uses an explicit env-configured fallback when surfaced in <code className="font-mono">configuredModel</code>.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Current Evaluation Progress</CardTitle>
            <CardDescription>
              {evaluation
                ? `Tracking ${evaluation.evaluationId} (version ${evaluation.version})`
                : 'No evaluation started in this session yet'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {evaluation ? (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#1c1917]">Status: {evaluation.status}</span>
                  <span className="font-mono text-[#ea580c]">
                    {processedCount} / {totalCount} candidates ({progressPct}%)
                  </span>
                </div>
                <Progress value={progressPct} />
                {health?.error && (
                  <div className="rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-xs text-rose-800">
                    <span className="font-mono font-semibold">{health.error.code}</span>: {health.error.message}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-[#1c1917]/55">
                Upload 1–20 resumes and submit a job description in Intake & JD to monitor live progress.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatusCard({ icon: Icon, label, value, badgeVariant, detail }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#1c1917]/55">{label}</span>
          <Icon className="h-4 w-4 text-[#1c1917]/60" />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <Badge variant={badgeVariant}>{value}</Badge>
        </div>
        <p className="mt-2 line-clamp-2 text-[11px] text-[#1c1917]/65" title={detail}>
          {detail}
        </p>
      </CardContent>
    </Card>
  );
}
