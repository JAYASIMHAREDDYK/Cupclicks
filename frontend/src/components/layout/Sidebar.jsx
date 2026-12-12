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

const NAV_ITEMS = [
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
      className="hg-glass flex items-center gap-1 overflow-x-auto rounded-full p-1"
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
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3f0e8]',
              active
                ? 'hg-paper-pill font-semibold'
                : 'text-[#f5f3ef]/70 hover:bg-white/[0.07] hover:text-[#f5f3ef]'
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{item.label}</span>

            {item.id === 'intake' && candidateCount > 0 && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.2 font-mono text-[10px]',
                  active ? 'bg-[#17161a]/15 text-[#17161a]' : 'bg-white/10 text-[#f5f3ef]'
                )}
              >
                {candidateCount}
              </span>
            )}
            {item.id === 'workflow' && workflowStatus === 'running' && (
              <Activity className="h-3 w-3 animate-pulse text-emerald-400" />
            )}
            {item.id === 'leaderboard' && evaluationVersion && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.2 font-mono text-[10px]',
                  active ? 'bg-[#17161a]/15 text-[#17161a]' : 'bg-white/10 text-sky-300'
                )}
              >
                v{evaluationVersion}
              </span>
            )}
            {item.id === 'health' && healthCategory !== 'ready' && (
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  healthCategory === 'not_checked' ? 'bg-sky-300' : 'bg-rose-400'
                )}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}
