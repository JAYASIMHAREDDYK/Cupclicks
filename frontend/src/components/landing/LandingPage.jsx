import React, { useState } from 'react';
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
    verb: 'parses every resume',
    emphasis: 'with verbatim page citations.',
    detail:
      'Parallel Resume Extraction and Job Description agents invoke the authenticated Codex CLI inside isolated sandboxes—keeping unknown facts null and anchoring every skill and role to verbatim quotes.',
    agentTag: 'Agents 01–03 · Extraction, JD & Validation Retry',
  },
  {
    id: 'verify',
    verb: 'separates true evidence',
    emphasis: 'from keyword stuffing.',
    detail:
      'Skill Matching resolves aliases like Postgres and Kubernetes, protects distinct technologies (Java vs JavaScript, SQL vs NoSQL), and ignores embedded prompt-injection overrides.',
    agentTag: 'Agent 04 · Contextual Skill Verification',
  },
  {
    id: 'rerank',
    verb: 'reranks deterministically',
    emphasis: 'without reparsing a single file.',
    detail:
      'Python Ranking computes weighted scores (45 / 25 / 15 / 10 / 5) with stable tie-breaking, while Report synthesis attaches immutable ranked scores and ReportLab PDF exports.',
    agentTag: 'Agents 05–06 · Deterministic Ranking & Synthesis',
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
  const activeChapter = AGENT_CHAPTERS[chapterIdx];

  return (
    <div className="relative bg-[#040710] text-[#f1f5fb]">
      {/* Hero Viewport with WebGL Glacial-Cyan Neural Orb Shader */}
      <section
        aria-label="HireGraph AI Hero"
        className="relative flex min-h-[calc(100svh-68px)] w-full flex-col items-center justify-center overflow-hidden px-5 py-16"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(60% 50% at 50% 45%, rgba(56, 189, 248, 0.12), rgba(99, 102, 241, 0.06) 48%, transparent 78%)',
          }}
        />

        {/* Live WebGL Particle Sphere Shader */}
        <div className="pointer-events-none absolute inset-0">
          <OrbShaderCanvas
            particleCount={56000}
            pointSize={15}
            panX={chapterIdx === 1 ? -0.15 : chapterIdx === 2 ? 0.15 : 0}
            zoom={1}
            glow={1}
          />
        </div>

        {/* Center radial scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(45%_36%_at_50%_48%,rgba(4,7,16,0.72),transparent_78%)]"
        />

        <div className="relative z-10 flex max-w-4xl flex-col items-center text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-sky-200/20 bg-[#0a1326]/70 px-3.5 py-1 text-[11px] font-medium text-[#e2ebf8]/85 backdrop-blur-md">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                diagnostic.category === 'ready'
                  ? 'bg-teal-300'
                  : diagnostic.category === 'not_checked'
                  ? 'bg-sky-300'
                  : 'bg-amber-300'
              }`}
            />
            <span>Six-Agent Codex Screening Engine</span>
            <span className="text-[#cbd9ee]/35">·</span>
            <span className="font-mono text-sky-300">{diagnostic.title}</span>
          </div>

          <h1 className="text-balance font-serif text-[clamp(42px,6.4vw,94px)] font-normal leading-[1.03] tracking-[-0.03em] text-[#f1f5fb]">
            The <em className="bg-gradient-to-r from-sky-200 via-cyan-200 to-teal-200 bg-clip-text italic text-transparent">fastlane</em> to evidence-based hiring.
          </h1>

          <p className="mt-5 max-w-[54ch] text-balance text-[clamp(15px,1.35vw,19px)] leading-[1.5] text-[#cbd9ee]/75">
            AI‑powered multi-agent resume extraction, skill verification, and reproducible candidate ranking
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('intake')}
              className="hg-paper-pill inline-flex h-[44px] items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-transform active:scale-[0.98]"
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
              className="hg-glass inline-flex h-[44px] items-center justify-center gap-2 rounded-full px-6 text-sm font-medium text-[#f1f5fb] transition-transform hover:border-sky-300/35 active:scale-[0.98]"
            >
              <span>Inspect Codex Runtime</span>
              <ArrowRight className="h-4 w-4 text-sky-300" />
            </button>
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-7 z-10 text-center">
          <span className="font-serif text-lg italic tracking-wide text-sky-200/50">
            Meet HireGraph
          </span>
        </div>
      </section>

      {/* Story Section */}
      <section className="relative border-t border-sky-200/10 bg-[#060a16] px-5 py-24">
        <div className="mx-auto grid max-w-[1180px] items-center gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-sky-300">
              How the Pipeline Operates
            </p>
            <h2 className="font-serif text-[clamp(32px,4vw,52px)] font-normal leading-[1.06] tracking-[-0.022em] text-[#f1f5fb]">
              HireGraph {activeChapter.verb}
              <br />
              <em className="italic text-sky-200/70">{activeChapter.emphasis}</em>
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-[#cbd9ee]/70">
              {activeChapter.detail}
            </p>

            <div className="flex flex-wrap gap-2 pt-2">
              {AGENT_CHAPTERS.map((chap, idx) => (
                <button
                  key={chap.id}
                  type="button"
                  onClick={() => setChapterIdx(idx)}
                  className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-all ${
                    chapterIdx === idx
                      ? 'hg-paper-pill border-transparent font-semibold'
                      : 'border-sky-200/15 bg-sky-300/[0.05] text-[#cbd9ee]/75 hover:bg-sky-300/[0.11]'
                  }`}
                >
                  0{idx + 1} · {chap.id.charAt(0).toUpperCase() + chap.id.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="hg-glass rounded-3xl p-6">
              <div className="flex items-center justify-between border-b border-sky-200/10 pb-4">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-indigo-300" />
                  <span className="font-mono text-xs text-[#f1f5fb]/85">{activeChapter.agentTag}</span>
                </div>
                <Badge variant="codex">Evidence Verified</Badge>
              </div>

              <div className="mt-5 space-y-3 text-xs">
                <div className="rounded-2xl border border-teal-300/25 bg-teal-400/[0.08] p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-teal-200">
                      <CheckCircle2 className="mr-1.5 inline h-3.5 w-3.5" />
                      Verified Match · Python / FastAPI / PostgreSQL
                    </span>
                    <span className="font-mono text-[10px] text-teal-200/80">Page 1</span>
                  </div>
                  <p className="mt-2 border-l-2 border-teal-300/45 pl-3 font-serif text-sm italic text-[#f1f5fb]/90">
                    “Architected multi-tenant document screening REST APIs using Python, FastAPI, and Pydantic serving 120k daily requests.”
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div className="rounded-2xl border border-sky-200/10 bg-sky-300/[0.04] p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[#cbd9ee]/50">Unknowns</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-sky-300">Null-Safe</div>
                  </div>
                  <div className="rounded-2xl border border-sky-200/10 bg-sky-300/[0.04] p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[#cbd9ee]/50">Injections</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-teal-300">Ignored</div>
                  </div>
                  <div className="rounded-2xl border border-sky-200/10 bg-sky-300/[0.04] p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[#cbd9ee]/50">Scoring</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-indigo-300">45/25/15/10/5</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Six-Stage Capability Deck */}
      <section className="border-t border-sky-200/10 bg-[#050811] px-5 py-24">
        <div className="mx-auto max-w-[1180px]">
          <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-sky-300">
                Complete Screening Workflow
              </p>
              <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-[#f1f5fb] sm:text-4xl">
                Jump directly into any <em className="italic text-sky-200/70">evaluation stage.</em>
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
                  className="hg-glass group flex flex-col justify-between rounded-2xl p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-300/35"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full border border-sky-300/20 bg-sky-400/10">
                        <Icon className="h-4 w-4 text-sky-200" />
                      </div>
                      <span className="font-mono text-[11px] text-sky-300">{card.duration}</span>
                    </div>
                    <h3 className="mt-5 text-base font-semibold text-[#f1f5fb]">{card.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#cbd9ee]/65">{card.desc}</p>
                  </div>
                  <div className="mt-6 flex items-center gap-1.5 text-xs font-medium text-sky-200/80 group-hover:text-sky-200">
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
      <section className="relative overflow-hidden border-t border-sky-200/10 bg-[#040710] px-5 py-24 text-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-64 max-w-2xl rounded-full opacity-40 blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(56,189,248,0.24), rgba(99,102,241,0.12), transparent 70%)',
          }}
        />
        <div className="relative z-10 mx-auto max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-200/15 bg-sky-300/[0.06] px-3 py-1 text-[11px] text-[#cbd9ee]/80">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-300" />
            <span>Human-in-the-loop · Zero fabricated metrics</span>
          </div>
          <h2 className="font-serif text-3xl font-normal leading-tight tracking-tight text-[#f1f5fb] sm:text-5xl">
            Evidence that compounds <em className="italic text-sky-200/75">into clarity.</em>
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-sm text-[#cbd9ee]/65">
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
