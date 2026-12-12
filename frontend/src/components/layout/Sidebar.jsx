import React from 'react';
import {
  Activity,
  BarChart3,
  FileSearch,
  GitBranch,
  Layers,
  ShieldAlert,
  SlidersHorizontal,
  UploadCloud,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { id: 'intake', label: 'Intake & JD', icon: UploadCloud, hint: 'Resumes & Job Spec' },
  { id: 'workflow', label: 'Agent Workflow', icon: GitBranch, hint: '6-Agent LangGraph SSE' },
  { id: 'leaderboard', label: 'Leaderboard', icon: Layers, hint: 'Ranked Candidates' },
  { id: 'candidate', label: 'Evidence & Report', icon: FileSearch, hint: 'Profile & Quotes' },
  { id: 'rerank', label: 'Dynamic Rerank', icon: SlidersHorizontal, hint: 'Compare Versions' },
  { id: 'benchmark', label: 'Benchmark Metrics', icon: BarChart3, hint: 'Ground-Truth Eval' },
  { id: 'health', label: 'Runtime Health', icon: ShieldAlert, hint: 'Codex CLI Status' },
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
    <aside className="flex w-64 shrink-0 flex-col border-r bg-slate-950 text-slate-100">
      <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 font-mono text-sm font-bold text-white shadow-sm">
          HG
        </div>
        <div>
          <div className="text-sm font-semibold tracking-tight text-white">HireGraph AI</div>
          <div className="text-[11px] text-slate-400">Talent Intelligence Console</div>
        </div>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 space-y-1 p-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                active
                  ? 'bg-blue-600/20 text-white ring-1 ring-inset ring-blue-500/40'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              )}
            >
              <span className="flex items-center gap-3">
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-blue-400' : 'text-slate-400')} />
                <span>
                  <span className="block text-xs font-medium">{item.label}</span>
                  <span className="block text-[10px] text-slate-400">{item.hint}</span>
                </span>
              </span>

              {item.id === 'intake' && candidateCount > 0 && (
                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                  {candidateCount}
                </span>
              )}
              {item.id === 'workflow' && workflowStatus === 'running' && (
                <Activity className="h-3.5 w-3.5 animate-pulse text-emerald-400" />
              )}
              {item.id === 'leaderboard' && evaluationVersion && (
                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-blue-300">
                  v{evaluationVersion}
                </span>
              )}
              {item.id === 'health' && healthCategory !== 'ready' && (
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    healthCategory === 'not_checked' ? 'bg-sky-400' : 'bg-rose-500'
                  )}
                />
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4 text-[11px] text-slate-400">
        <div className="font-medium text-slate-300">Decision Support Notice</div>
        <p className="mt-1 leading-relaxed text-slate-400">
          Scores and rankings surface verified evidence for human review. Hiring decisions remain with people.
        </p>
      </div>
    </aside>
  );
}
