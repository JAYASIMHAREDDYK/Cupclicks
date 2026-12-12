import React from 'react';
import {
  Activity,
  BarChart3,
  FileSearch,
  GitBranch,
  Layers,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export const NAV_ITEMS = [
  { id: 'landing', label: 'Overview', icon: Sparkles },
  { id: 'intake', label: 'Intake & JD', icon: UploadCloud },
  { id: 'workflow', label: 'Workflow', icon: GitBranch },
  { id: 'leaderboard', label: 'Leaderboard', icon: Layers },
  { id: 'candidate', label: 'Evidence', icon: FileSearch },
  { id: 'rerank', label: 'Rerank', icon: SlidersHorizontal },
  { id: 'benchmark', label: 'Benchmark', icon: BarChart3 },
  { id: 'health', label: 'Health', icon: ShieldAlert },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  candidateCount,
  evaluationVersion,
  workflowStatus,
  healthCategory,
}) {
  return (
    <nav
      aria-label="Primary navigation"
      className="hg-glass flex snap-x snap-mandatory items-center gap-1 overflow-x-auto rounded-full p-1"
    >
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            className={cn(
              'inline-flex min-h-[34px] shrink-0 snap-start items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 xl:px-3 xl:text-xs',
              active
                ? 'hg-paper-pill font-semibold'
                : 'text-stone-600 hover:bg-stone-100 hover:text-[#1c1917]'
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{item.label}</span>

            {item.id === 'intake' && candidateCount > 0 && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.2 font-mono text-[10px]',
                  active ? 'bg-white/20 text-[#fffdf9]' : 'bg-[#fed7aa] text-[#1c1917]'
                )}
              >
                {candidateCount}
              </span>
            )}
            {item.id === 'workflow' && workflowStatus === 'running' && (
              <Activity className="h-3 w-3 animate-pulse text-emerald-600" />
            )}
            {item.id === 'leaderboard' && evaluationVersion && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.2 font-mono text-[10px]',
                  active ? 'bg-white/20 text-[#fffdf9]' : 'bg-[#fef08a] text-[#1c1917]'
                )}
              >
                v{evaluationVersion}
              </span>
            )}
            {item.id === 'health' && healthCategory !== 'ready' && (
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  healthCategory === 'not_checked' ? 'bg-orange-400' : 'bg-rose-500'
                )}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}
