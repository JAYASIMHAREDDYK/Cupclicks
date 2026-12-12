import React from 'react';

const COLORS = {
  pending: '#b9a6a0',
  running: '#ea580c',
  completed: '#168363',
  failed: '#ba3557',
  skipped: '#8a7b74',
};

export function AgentActivityMap({ agents, states, events, onSelect }) {
  const completed = agents.filter(({ id }) => states?.[id]?.status === 'completed').length;
  const running = agents.filter(({ id }) => states?.[id]?.status === 'running').length;
  const latest = events?.[events.length - 1];

  return (
    <section aria-label="Live agent activity" className="rounded-[2rem] bg-[#fff0e6] p-4 shadow-[8px_8px_20px_#e5c7b6,inset_3px_3px_9px_#ffffff] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-stone-900">Agent activity</h2>
          <p className="text-xs text-stone-600">Moving packets indicate active agents. Click any node below to inspect telemetry.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] text-stone-700">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#b9a6a0]" />Pending</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#ea580c]" />Running</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#168363]" />Done</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#ba3557]" />Failed</span>
          </div>
          <p aria-live="polite" className="rounded-full bg-white/80 px-3 py-1.5 font-mono text-xs text-stone-800">
            {completed}/{agents.length} complete · {running} active
          </p>
        </div>
      </div>
      <svg viewBox="0 0 460 300" className="mx-auto w-full max-w-xl" role="img" aria-label="Activity paths between agents and workflow hub">
        <defs>
          <radialGradient id="agent-clay-hub" cx="34%" cy="27%" r="78%">
            <stop offset="0%" stopColor="#fff8df" />
            <stop offset="48%" stopColor="#ffb5a2" />
            <stop offset="100%" stopColor="#c65970" />
          </radialGradient>
          <radialGradient id="agent-clay-node" cx="30%" cy="25%" r="80%">
            <stop offset="0%" stopColor="#fff" />
            <stop offset="100%" stopColor="#f3caba" />
          </radialGradient>
        </defs>
        {agents.map((agent, index) => {
          const angle = (index / agents.length) * Math.PI * 2 - Math.PI / 2;
          const x = 230 + 172 * Math.cos(angle);
          const y = 150 + 122 * Math.sin(angle);
          const status = states?.[agent.id]?.status || 'pending';
          const color = COLORS[status] || COLORS.pending;
          const path = `M ${x} ${y} Q ${(x + 230) / 2 + (y - 150) / 5} ${(y + 150) / 2} 230 150`;
          return (
            <g key={agent.id}>
              <path d={path} fill="none" stroke={color} opacity={status === 'pending' ? 0.35 : 0.8} strokeWidth={status === 'running' ? 2.8 : 1.5} />
              {status === 'running' && (
                <circle r="4.5" fill={color} className="motion-reduce:hidden">
                  <animateMotion path={path} dur="1.5s" repeatCount="indefinite" />
                </circle>
              )}
              <circle cx={x} cy={y + 3} r="16" fill="#d7a398" opacity="0.5" />
              <circle cx={x} cy={y} r="16" fill="url(#agent-clay-node)" stroke={color} strokeWidth="2">
                <title>{agent.name}: {status}</title>
              </circle>
              <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#3f2924">{index + 1}</text>
            </g>
          );
        })}
        <circle cx="230" cy="156" r="53" fill="#d0938a" opacity="0.5" />
        <circle cx="230" cy="150" r="53" fill="url(#agent-clay-hub)" />
        <path d="M201 151l18-22 32 7 8 26-29 13-29-24 50-15-21 39-11-46 40 33-58-11" fill="none" stroke="#fff6e4" strokeWidth="2" opacity="0.8" />
        {[[201,151],[219,129],[251,136],[259,162],[230,175]].map(([x,y]) => <circle key={x} cx={x} cy={y} r="4" fill="#fff6e4" />)}
      </svg>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {agents.map((agent, index) => {
          const status = states?.[agent.id]?.status || 'pending';
          return (
            <button type="button" key={agent.id} onClick={() => onSelect(agent.id)}
              aria-label={`Inspect ${agent.name}, ${status}`}
              className="flex min-w-0 items-center gap-2 rounded-xl bg-[#fff6f0] px-2.5 py-2 text-left text-xs text-stone-800 shadow-[3px_3px_7px_#dfb6a5,inset_2px_2px_3px_#fff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-600">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full font-mono text-[10px]" style={{ background: COLORS[status] || COLORS.pending, color: 'white' }}>{index + 1}</span>
              <span className="truncate" title={agent.name}>{agent.name}</span>
            </button>
          );
        })}
      </div>
      {latest && <p className="mt-4 break-words text-xs text-stone-700">Latest event: {latest.type.replaceAll('_', ' ')}{latest.agent ? ` · ${latest.agent.replaceAll('_', ' ')}` : ''}</p>}
    </section>
  );
}
