import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  FileSearch,
  ExternalLink,
  GitBranch,
  Layers,
  Loader2,
  Menu,
  Radio,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  UploadCloud,
  WifiOff,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { API_BASE_URL, IS_MOCK_MODE } from '@/api/client';
import { cn } from '@/lib/utils';
import { NAV_ITEMS, Sidebar } from './Sidebar';

const ICON_MAP = {
  landing: Sparkles,
  intake: UploadCloud,
  workflow: GitBranch,
  leaderboard: Layers,
  candidate: FileSearch,
  rerank: SlidersHorizontal,
  benchmark: BarChart3,
  health: ShieldAlert,
};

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const statusBadgeVariant =
    diagnostic.category === 'ready'
      ? 'success'
      : diagnostic.category === 'not_checked'
      ? 'info'
      : diagnostic.severity === 'warning'
      ? 'warning'
      : 'destructive';

  const shortHealthLabel =
    diagnostic.category === 'ready'
      ? health?.configuredModel?.includes('gemini')
        ? 'Fallback Ready'
        : 'Runtime Ready'
      : diagnostic.category === 'not_checked'
      ? 'Not Probed'
      : diagnostic.category === 'usage_limit_reached'
      ? 'Usage Limit'
      : diagnostic.category === 'auth_required'
      ? 'Auth Required'
      : diagnostic.category === 'backend_disconnected'
      ? 'Disconnected'
      : 'Unavailable';

  const activeNavLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Overview';

  const handleMobileSelect = (id) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#fafaf9]/95 backdrop-blur-xl">
      {IS_MOCK_MODE && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 bg-gradient-to-r from-[#fef08a] to-[#fed7aa] px-3 py-1.5 text-center text-[11px] font-semibold text-[#1c1917] sm:px-4 sm:text-xs"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            ISOLATED MOCK MODE ENABLED (VITE_MOCK_MODE=true) — Displaying contract test doubles, not live Codex backend responses.
          </span>
        </div>
      )}

      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3.5 py-2.5 sm:px-5">
        {/* Brand Wordmark */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => handleMobileSelect('landing')}
            className="group flex items-center gap-2 text-left focus-visible:outline-none"
          >
            <span className="hg-peach-pill flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold transition-transform group-hover:scale-105">
              hg
            </span>
            <span className="text-sm font-semibold tracking-tight text-[#1c1917] sm:text-base">
              hiregraph
            </span>
            <span className="hidden rounded-full border border-orange-200 bg-[#fff7ed] px-2 py-0.5 font-mono text-[10px] text-orange-800 sm:inline-flex">
              codex
            </span>
          </button>
        </div>

        {/* Desktop Floating Pill Dock */}
        <div className="hidden min-w-0 lg:block">
          <Sidebar
            activeTab={activeTab}
            onSelectTab={onSelectTab}
            candidateCount={candidateCount}
            evaluationVersion={evaluationVersion}
            workflowStatus={workflowStatus}
            healthCategory={diagnostic.category}
          />
        </div>

        {/* Right Controls + Mobile Drawer Toggle */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {evaluation && (
            <div className="hidden items-center gap-2 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs 2xl:flex">
              <span className="max-w-[104px] truncate font-mono text-[11px] text-stone-700" title={evaluation.evaluationId}>
                {evaluation.evaluationId}
              </span>
              <Badge variant="outline" className="text-[10px]">
                v{evaluation.version}
              </Badge>
              {totalCount > 0 && (
                <span className="font-mono text-[11px] text-orange-700">
                  {processedCount}/{totalCount}
                </span>
              )}
            </div>
          )}

          {streamStatus !== 'idle' && (
            <div className="hidden items-center gap-1.5 2xl:flex">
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
                  Stop
                </Button>
              )}
            </div>
          )}

          {!IS_MOCK_MODE && (
            <a
              href={`${API_BASE_URL}/docs`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:border-orange-300 hover:bg-orange-50"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Judge API
            </a>
          )}

          <button
            type="button"
            onClick={onOpenHealthTab}
            title={`${diagnostic.title} · API: ${API_BASE_URL}`}
            aria-label={diagnostic.title}
            className="flex max-w-[148px] items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1.5 text-left shadow-xs transition-colors hover:border-orange-300 hover:bg-[#fff7ed]/60 sm:max-w-none sm:gap-2 sm:px-3"
          >
            {diagnostic.category === 'ready' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : diagnostic.category === 'backend_disconnected' ? (
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-rose-600" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            )}
            <span className="truncate text-[11px] font-medium text-[#1c1917] sm:text-xs">
              {shortHealthLabel}
            </span>
            <Badge variant={statusBadgeVariant} className="hidden text-[10px] xl:inline-flex">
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
            className="hidden h-8 w-8 sm:inline-flex"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
          </Button>

          {/* Mobile Menu Trigger (< lg) */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className="h-8 gap-1.5 px-2.5 lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span className="text-[11px] font-semibold">{activeNavLabel}</span>
          </Button>
        </div>
      </div>

      {/* Tablet / Mobile Navigation Grid Drawer (< lg) */}
      {mobileMenuOpen && (
        <div className="border-t border-stone-200 bg-white/95 px-3.5 py-3 shadow-lg lg:hidden">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {NAV_ITEMS.map((item) => {
              const Icon = ICON_MAP[item.id] || Sparkles;
              const active = activeTab === item.id;
              return (
                <button
                  key={`mob-nav-${item.id}`}
                  type="button"
                  onClick={() => handleMobileSelect(item.id)}
                  className={cn(
                    'flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all',
                    active
                      ? 'hg-paper-pill border-transparent font-semibold'
                      : 'border-stone-200 bg-stone-50/80 text-stone-700 hover:bg-[#fff7ed]'
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'intake' && candidateCount > 0 && (
                    <span className="rounded-full bg-[#fed7aa] px-1.5 py-0.5 font-mono text-[10px] text-[#1c1917]">
                      {candidateCount}
                    </span>
                  )}
                  {item.id === 'workflow' && workflowStatus === 'running' && (
                    <Activity className="h-3 w-3 animate-pulse text-emerald-500" />
                  )}
                  {item.id === 'leaderboard' && evaluationVersion && (
                    <span className="rounded-full bg-[#fef08a] px-1.5 py-0.5 font-mono text-[10px] text-[#1c1917]">
                      v{evaluationVersion}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 flex items-center justify-between border-t border-stone-100 pt-2.5 text-[11px] text-stone-500">
            <span className="truncate font-mono">API: {API_BASE_URL}</span>
            <button
              type="button"
              onClick={() => onRefreshHealth(false)}
              disabled={healthLoading}
              className="inline-flex items-center gap-1 font-medium text-orange-700"
            >
              <RefreshCw className={`h-3 w-3 ${healthLoading ? 'animate-spin' : ''}`} />
              Refresh Status
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
