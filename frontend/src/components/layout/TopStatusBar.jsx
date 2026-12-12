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
import { Sidebar } from './Sidebar';

export function TopStatusBar({
  activeTab,
  onSelectTab,
  candidateCount,
  evaluationVersion,
  workflowStatus,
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
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#08080a]/80 backdrop-blur-xl">
      {IS_MOCK_MODE && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 bg-[#e6bc73] px-4 py-1.5 text-xs font-semibold text-[#17161a]"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            ISOLATED MOCK MODE ENABLED (VITE_MOCK_MODE=true) — Displaying contract test doubles, not live Codex backend responses.
          </span>
        </div>
      )}

      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-5 py-3">
        {/* Brand Wordmark inspired by Hiregram */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectTab('landing')}
            className="group flex items-center gap-2 text-left focus-visible:outline-none"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#f3f0e8] font-mono text-[11px] font-bold text-[#17161a] transition-transform group-hover:scale-105">
              hg
            </span>
            <span className="text-base font-semibold tracking-tight text-[#f5f3ef]">
              hiregraph
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] text-[#f5f3ef]/60">
              codex
            </span>
          </button>
        </div>

        {/* Floating Smoked-Glass Pill Navigation Dock */}
        <div className="order-3 w-full overflow-x-auto pb-1 lg:order-2 lg:w-auto lg:pb-0">
          <Sidebar
            activeTab={activeTab}
            onSelectTab={onSelectTab}
            candidateCount={candidateCount}
            evaluationVersion={evaluationVersion}
            workflowStatus={workflowStatus}
            healthCategory={diagnostic.category}
          />
        </div>

        {/* Right Telemetry & Health Status Pill */}
        <div className="order-2 flex flex-wrap items-center gap-2 lg:order-3">
          {evaluation && (
            <div className="hidden items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs sm:flex">
              <span className="font-mono text-[11px] text-[#f5f3ef]/80">
                {evaluation.evaluationId}
              </span>
              <Badge variant="outline" className="text-[10px]">
                v{evaluation.version}
              </Badge>
              {totalCount > 0 && (
                <span className="font-mono text-[11px] text-[#e6bc73]">
                  {processedCount}/{totalCount}
                </span>
              )}
            </div>
          )}

          {streamStatus !== 'idle' && (
            <div className="flex items-center gap-1.5">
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
                  <Square className="h-3 w-3 text-rose-300" />
                  Stop
                </Button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenHealthTab}
            title={`API: ${API_BASE_URL}`}
            className="flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-left transition-colors hover:border-white/25 hover:bg-white/[0.08]"
          >
            {diagnostic.category === 'ready' ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
            ) : diagnostic.category === 'backend_disconnected' ? (
              <WifiOff className="h-3.5 w-3.5 text-rose-300" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 text-amber-200" />
            )}
            <span className="text-xs font-medium text-[#f5f3ef]">{diagnostic.title}</span>
            <Badge variant={statusBadgeVariant} className="hidden text-[10px] sm:inline-flex">
              {health?.cliInstalled ? `CLI ${health.cliVersion || 'Ready'}` : 'Offline'}
            </Badge>
          </button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onRefreshHealth(false)}
            disabled={healthLoading}
            aria-label="Refresh backend health"
            title="Refresh backend health"
            className="h-8 w-8"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>
    </header>
  );
}
