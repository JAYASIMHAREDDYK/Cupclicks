import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileSearch,
  GitBranch,
  Layers,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { OrbShaderCanvas } from './OrbShaderCanvas';

const AGENT_CHAPTERS = [
  {
    id: 'extract',
    verb: 'parses & extracts',
    emphasis: 'with verbatim page citations.',
    detail:
      'Document Parsing, Resume Extraction, JD Analysis, and Missing Information agents invoke the authenticated Codex CLI inside isolated sandboxes—keeping unknown facts null and anchoring every skill to verbatim quotes.',
    agentTag: 'Agents 01–06 · Parsing, Extraction, JD, Normalisation & Verification',
    quote:
      '“Architected multi-tenant document screening REST APIs using Python, FastAPI, and Pydantic serving 120k daily requests.”',
    quoteBadge: 'Verified Match · Python / FastAPI / PostgreSQL',
    pageLabel: 'Page 1',
    orb: { panX: -0.55, panY: 0.06, zoom: 1.15 },
  },
  {
    id: 'verify',
    verb: 'separates true evidence',
    emphasis: 'from keyword stuffing.',
    detail:
      'Skill Matching and Experience Analysis resolve aliases like Postgres and Kubernetes, exclude irrelevant or overlapping tenures, protect distinct terms (Java vs JavaScript, SQL vs NoSQL), and ignore prompt injections.',
    agentTag: 'Agents 07–08 · Contextual Skill Matching & Experience Analysis',
    quote:
      '“Engineered production Py3 and FastAPI ASGI services with Postgres 15 and k8s autoscaling; ATS keyword blocks without role evidence rejected.”',
    quoteBadge: 'Alias Resolved · Py3 / Postgres 15 / k8s',
    pageLabel: 'Page 2',
    orb: { panX: 0.45, panY: -0.05, zoom: 1.05 },
  },
  {
    id: 'rerank',
    verb: 'reranks & verifies',
    emphasis: 'under Supervisor control.',
    detail:
      'Ranking, Report Generation, and Report Verification operate under LangGraph Supervisor orchestration—computing weighted scores (45 / 25 / 15 / 10 / 5) and auditing immutable snapshots before export.',
    agentTag: 'Agents 09–12 · Ranking, Report Synthesis, Audit & Supervisor',
    quote:
      '“Version 2 rerank reused 15 validated candidate profiles from SQLite cache and updated rank deltas with evidence-cited movement reasons.”',
    quoteBadge: 'Immutable Snapshot · v1 → v2 Diff Ready',
    pageLabel: 'ReportLab PDF',
    orb: { panX: 0.0, panY: 0.08, zoom: 0.94 },
  },
];

const PIPELINE_CARDS = [
  {
    tab: 'intake',
    title: 'Bulk Resume Intake',
    duration: '10–20 files',
    desc: 'Drop PDF, DOCX, and TXT batches with duplicate checks and structured JD weight overrides.',
    icon: Layers,
  },
  {
    tab: 'workflow',
    title: 'Live LangGraph Stream',
    duration: 'Real-time SSE',
    desc: 'Watch parallel extraction, bounded validation retries, cache hits, and Codex call telemetry.',
    icon: GitBranch,
  },
  {
    tab: 'leaderboard',
    title: 'Candidate Leaderboard',
    duration: 'Deterministic',
    desc: 'Inspect backend-computed ranks, mandatory skill coverage, missing info counts, and score charts.',
    icon: Sparkles,
  },
  {
    tab: 'candidate',
    title: 'Evidence & Reports',
    duration: 'Page-cited',
    desc: 'Jump from verified, transferable, or missing claims directly to verbatim PDF page quotes.',
    icon: FileSearch,
  },
  {
    tab: 'rerank',
    title: 'Dynamic JD Reranking',
    duration: 'Cached profiles',
    desc: 'Edit requirements or category weights and compare v1 vs v2 rank movements side by side.',
    icon: SlidersHorizontal,
  },
  {
    tab: 'benchmark',
    title: 'Ground-Truth Metrics',
    duration: '15-resume bench',
    desc: 'Measure extraction accuracy, skill F1, ranking correlation, and latency—never fabricated.',
    icon: Activity,
  },
];

export function LandingPage({ onNavigate, onRunProbe, diagnostic }) {
  const [chapterIdx, setChapterIdx] = useState(0);
  const [scrollProg, setScrollProg] = useState(0);
  const [manualLock, setManualLock] = useState(false);
  const [isCompactMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const storyRef = useRef(null);
  const activeChapter = AGENT_CHAPTERS[chapterIdx];

  // Continuous scroll-scrubbed choreography across the sticky story viewport
  useEffect(() => {
    const onScroll = () => {
      const el = storyRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, -rect.top / scrollable));
      setScrollProg(progress);
      if (!manualLock) {
        const nextIdx = progress < 0.34 ? 0 : progress < 0.68 ? 1 : 2;
        setChapterIdx((prev) => (prev !== nextIdx ? nextIdx : prev));
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [manualLock]);

  const interpPanX = manualLock
    ? activeChapter.orb.panX
    : scrollProg < 0.5
    ? -0.55 + (scrollProg / 0.5) * 1.0
    : 0.45 - ((scrollProg - 0.5) / 0.5) * 0.45;
  const interpPanY = manualLock
    ? activeChapter.orb.panY
    : scrollProg < 0.5
    ? 0.06 - (scrollProg / 0.5) * 0.11
    : -0.05 + ((scrollProg - 0.5) / 0.5) * 0.13;
  const interpZoom = manualLock ? activeChapter.orb.zoom : 1.15 - scrollProg * 0.21;

  const selectChapter = (idx) => {
    setManualLock(true);
    setChapterIdx(idx);
    setTimeout(() => setManualLock(false), 1800);
  };

  const handleCardPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = `${Math.round(((e.clientX - rect.left) / rect.width) * 100)}%`;
    const y = `${Math.round(((e.clientY - rect.top) / rect.height) * 100)}%`;
    e.currentTarget.style.setProperty('--hg-lx', x);
    e.currentTarget.style.setProperty('--hg-ly', y);
  };

  return (
    <div className="relative bg-[#fffdf9] text-[#1c1917]">
      {/* Hero Viewport with Bold Peach & Gold WebGL Curl-Noise Particle Orb */}
      <section
        aria-label="HireGraph AI Hero"
        className="relative flex min-h-[calc(100svh-68px)] w-full flex-col items-center justify-center overflow-hidden px-5 py-16"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(60% 52% at 50% 45%, rgba(254, 240, 138, 0.42), rgba(254, 215, 170, 0.36) 46%, rgba(255, 253, 249, 0) 78%)',
          }}
        />

        <div className="pointer-events-none absolute inset-0">
          <OrbShaderCanvas
            particleCount={isCompactMobile ? 24000 : 56000}
            pointSize={isCompactMobile ? 20 : 19}
            panX={0}
            panY={0}
            zoom={1}
            glow={1}
          />
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(38%_30%_at_50%_48%,rgba(255,253,249,0.48),transparent_68%)]"
        />

        <div className="relative z-10 flex max-w-4xl flex-col items-center text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white/85 px-3.5 py-1 text-[11px] font-medium text-[#44403c] shadow-sm backdrop-blur-md">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                diagnostic.category === 'ready'
                  ? 'bg-emerald-500'
                  : diagnostic.category === 'not_checked'
                  ? 'bg-orange-400'
                  : 'bg-amber-500'
              }`}
            />
            <span>12-Agent Codex Screening Engine</span>
            <span className="text-[#a8a29e]">·</span>
            <span className="font-mono text-orange-800">{diagnostic.title}</span>
          </div>

          <h1 className="text-balance font-serif text-[clamp(32px,8.2vw,92px)] font-normal leading-[1.06] tracking-[-0.03em] text-[#1c1917]">
            The{' '}
            <em className="relative inline-block italic text-[#1c1917]">
              <span className="relative z-10">fastlane</span>
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-[0.09em] -z-0 h-[0.26em] rounded-full bg-gradient-to-r from-[#fef08a] to-[#fed7aa]"
              />
            </em>{' '}
            to evidence-based hiring.
          </h1>

          <p className="mt-5 max-w-[54ch] text-balance text-[clamp(15px,1.35vw,19px)] leading-[1.5] text-[#57534e]">
            AI‑powered multi-agent resume extraction, skill verification, and reproducible candidate ranking
          </p>

          <div className="mt-8 flex w-full max-w-sm flex-col items-stretch justify-center gap-3 sm:mt-9 sm:max-w-none sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={() => onNavigate('intake')}
              className="hg-paper-pill inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-transform active:scale-[0.98] sm:h-[44px] sm:w-auto"
            >
              <span>Upload Resumes &amp; Screen</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onRunProbe?.();
                onNavigate('health');
              }}
              className="hg-glass inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-medium text-[#1c1917] transition-transform hover:border-orange-300 active:scale-[0.98] sm:h-[44px] sm:w-auto"
            >
              <span>Inspect Codex Runtime</span>
              <ArrowRight className="h-4 w-4 text-orange-600" />
            </button>
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-7 z-10 text-center">
          <span className="font-serif text-lg italic tracking-wide text-[#78716c]">
            Scroll to meet HireGraph
          </span>
        </div>
      </section>

      {/* Scroll-Choreographed 3-Chapter Story Section */}
      <section
        ref={storyRef}
        aria-label="How HireGraph Works"
        className="relative border-t border-orange-200/60 bg-gradient-to-b from-[#fffaf0] to-[#fff7ed] lg:min-h-[190vh]"
      >
        <div className="mx-auto flex max-w-[1180px] items-center px-5 py-20 lg:sticky lg:top-16 lg:min-h-[calc(100svh-64px)] lg:py-12">
          {/* Subtle ambient WebGL orb responding to scroll chapters */}
          <div className="pointer-events-none absolute inset-0 opacity-45">
            <OrbShaderCanvas
              particleCount={24000}
              pointSize={17}
              panX={interpPanX}
              panY={interpPanY}
              zoom={interpZoom}
              glow={0.95}
            />
          </div>

          <div className="relative z-10 grid w-full items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="min-w-0 space-y-5 lg:col-span-6 lg:space-y-6">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-orange-700 sm:tracking-[0.22em]">
                  How the Pipeline Operates
                </p>
                <span className="rounded-full border border-orange-200 bg-white/85 px-2.5 py-0.5 font-mono text-[10px] text-[#57534e]">
                  0{chapterIdx + 1} / 03
                </span>
              </div>

              <div className="h-1 w-32 overflow-hidden rounded-full bg-orange-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 transition-all duration-300"
                  style={{ width: `${((chapterIdx + 1) / AGENT_CHAPTERS.length) * 100}%` }}
                />
              </div>

              <h2 className="font-serif text-[clamp(28px,6.6vw,52px)] font-normal leading-[1.08] tracking-[-0.022em] text-[#1c1917] transition-all duration-300">
                HireGraph {activeChapter.verb}
                <br />
                <em className="italic text-orange-700/85">{activeChapter.emphasis}</em>
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-[#57534e]">
                {activeChapter.detail}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {AGENT_CHAPTERS.map((chap, idx) => (
                  <button
                    key={chap.id}
                    type="button"
                    onClick={() => selectChapter(idx)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all sm:px-4 ${
                      chapterIdx === idx
                        ? 'hg-paper-pill border-transparent font-semibold'
                        : 'border-orange-200 bg-white/80 text-[#57534e] hover:bg-[#ffedd5]/60 hover:text-[#1c1917]'
                    }`}
                  >
                    0{idx + 1} · {chap.id.charAt(0).toUpperCase() + chap.id.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-w-0 lg:col-span-6">
              <div
                onPointerMove={handleCardPointerMove}
                className="hg-glass rounded-3xl p-4 transition-all duration-300 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-200/70 pb-4">
                  <div className="flex min-w-0 items-center gap-2">
                    <Cpu className="h-4 w-4 shrink-0 text-orange-600" />
                    <span className="truncate font-mono text-[11px] text-[#44403c] sm:text-xs">{activeChapter.agentTag}</span>
                  </div>
                  <Badge variant="codex">Evidence Verified</Badge>
                </div>

                <div className="mt-4 space-y-3 text-xs sm:mt-5">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-900">
                        <CheckCircle2 className="mr-1.5 inline h-3.5 w-3.5 text-emerald-600" />
                        {activeChapter.quoteBadge}
                      </span>
                      <span className="font-mono text-[10px] text-emerald-700">{activeChapter.pageLabel}</span>
                    </div>
                    <p className="mt-2 border-l-2 border-emerald-400 pl-3 font-serif text-sm italic text-[#1c1917]/85">
                      {activeChapter.quote}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3 sm:gap-3">
                    <div className="rounded-2xl border border-amber-200/80 bg-[#fefce8] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#78716c]">Unknowns</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-amber-800">Null-Safe</div>
                    </div>
                    <div className="rounded-2xl border border-orange-200/80 bg-[#fff7ed] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#78716c]">Injections</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-emerald-700">Ignored</div>
                    </div>
                    <div className="rounded-2xl border border-orange-200/80 bg-white p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#78716c]">Scoring</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-orange-800">45/25/15/10/5</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Six-Stage Capability Deck */}
      <section className="border-t border-orange-200/60 bg-[#fffdf9] px-5 py-24">
        <div className="mx-auto max-w-[1180px]">
          <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-orange-700">
                Complete Screening Workflow
              </p>
              <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-[#1c1917] sm:text-4xl">
                Jump directly into any <em className="italic text-orange-700/80">evaluation stage.</em>
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('intake')}
              className="hg-paper-pill inline-flex h-9 items-center gap-2 rounded-full px-5 text-xs font-semibold"
            >
              Start Screening Flow
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {PIPELINE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.tab}
                  type="button"
                  onClick={() => onNavigate(card.tab)}
                  onPointerMove={handleCardPointerMove}
                  className="hg-glass group flex flex-col justify-between rounded-2xl p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-300"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full border border-orange-200 bg-gradient-to-br from-[#fef9c3] to-[#fed7aa]">
                        <Icon className="h-4 w-4 text-[#1c1917]" />
                      </div>
                      <span className="font-mono text-[11px] text-orange-700">{card.duration}</span>
                    </div>
                    <h3 className="mt-5 text-base font-semibold text-[#1c1917]">{card.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#57534e]">{card.desc}</p>
                  </div>
                  <div className="mt-6 flex items-center gap-1.5 text-xs font-medium text-orange-700 group-hover:text-orange-900">
                    <span>Open stage</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="relative overflow-hidden border-t border-orange-200/60 bg-gradient-to-b from-[#fffaf0] to-[#fff3e0] px-5 py-24 text-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-64 max-w-2xl rounded-full opacity-60 blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(254,240,138,0.65), rgba(254,215,170,0.45), transparent 70%)',
          }}
        />
        <div className="relative z-10 mx-auto max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white/85 px-3 py-1 text-[11px] text-[#44403c]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>Human-in-the-loop · Zero fabricated metrics</span>
          </div>
          <h2 className="font-serif text-3xl font-normal leading-tight tracking-tight text-[#1c1917] sm:text-5xl">
            Evidence that compounds <em className="italic text-orange-700/80">into clarity.</em>
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-sm text-[#57534e]">
            Begin with 10–20 resumes or load our 15-candidate labelled benchmark to inspect every quote, score breakdown, and rerank movement.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('intake')}
              className="hg-paper-pill inline-flex h-[44px] items-center gap-2 rounded-full px-7 text-sm font-semibold"
            >
              Begin Screening Flow
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
