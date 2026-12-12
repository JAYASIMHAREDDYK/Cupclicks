import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Radio,
  RefreshCw,
  ShieldAlert,
  Square,
  WifiOff,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { API_BASE_URL, IS_MOCK_MODE } from '@/api/client';

export function TopStatusBar({
  diagnostic,
  health,
  healthLoading,
  onRefreshHealth,
  onOpenHealthTab,
  evaluation,
  streamStatus,
  processedCount,
  totalCount,
  onCancelStream,
}) {
  const statusBadgeVariant =
    diagnostic.category === 'ready'
      ? 'success'
      : diagnostic.category === 'not_checked'
      ? 'info'
      : diagnostic.severity === 'warning'
      ? 'warning'
      : 'destructive';

  return (
    <header className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur">
      {IS_MOCK_MODE && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-xs font-semibold text-slate-950"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            ISOLATED MOCK MODE ENABLED (VITE_MOCK_MODE=true) — Displaying contract test doubles, not live Codex backend responses.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenHealthTab}
            className="flex items-center gap-2 rounded-md border px-2.5 py-1 text-left transition-colors hover:bg-slate-50"
          >
            {diagnostic.category === 'ready' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : diagnostic.category === 'backend_disconnected' ? (
              <WifiOff className="h-4 w-4 text-rose-600" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-600" />
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-800">{diagnostic.title}</span>
                <Badge variant={statusBadgeVariant} className="text-[10px]">
                  {health?.cliInstalled ? `CLI ${health.cliVersion || 'Detected'}` : 'Disconnected'}
                </Badge>
              </div>
              <div className="font-mono text-[10px] text-slate-500">API: {API_BASE_URL}</div>
            </div>
          </button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onRefreshHealth(false)}
            disabled={healthLoading}
            title="Refresh backend health"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Check Status</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {evaluation && (
            <div className="flex items-center gap-2 rounded-md border bg-slate-50 px-3 py-1.5 text-xs">
              <span className="font-mono font-medium text-slate-700">
                {evaluation.evaluationId}
              </span>
              <Badge variant="outline">v{evaluation.version}</Badge>
              {totalCount > 0 && (
                <span className="font-mono text-[11px] text-slate-600">
                  {processedCount}/{totalCount} candidates
                </span>
              )}
            </div>
          )}

          {streamStatus !== 'idle' && (
            <div className="flex items-center gap-2">
              <Badge
                variant={
                  streamStatus === 'connected'
                    ? 'success'
                    : streamStatus === 'reconnecting'
                    ? 'warning'
                    : streamStatus === 'failed'
                    ? 'destructive'
                    : 'secondary'
                }
              >
                {streamStatus === 'connected' || streamStatus === 'connecting' ? (
                  <Radio className="h-3 w-3 animate-pulse" />
                ) : streamStatus === 'reconnecting' ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : null}
                <span>SSE: {streamStatus}</span>
              </Badge>

              {(streamStatus === 'connected' || streamStatus === 'connecting' || streamStatus === 'reconnecting') && (
                <Button type="button" variant="outline" size="sm" onClick={onCancelStream}>
                  <Square className="h-3 w-3 text-rose-600" />
                  Disconnect Stream
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
