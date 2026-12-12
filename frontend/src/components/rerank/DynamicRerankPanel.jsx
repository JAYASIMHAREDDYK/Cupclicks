import React, { useMemo } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  GitCompare,
  Minus,
  RefreshCw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { JobDescriptionEditor } from '@/components/intake/JobDescriptionEditor';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CHART_TOOLTIP_STYLE } from '@/lib/utils';

const REVISED_BENCHMARK_JD = `Applied AI & Kubernetes Orchestration Specialist (Revised Requirements)
Location: Bengaluru / Hybrid

Revised hiring focus prioritizing hands-on multi-agent orchestration (LangGraph), Kubernetes production deployments, and shipped AI document projects over raw tenure length.

Mandatory Requirements:
- 2+ years (24+ months) of production software engineering experience in Python and FastAPI.
- Production experience with PostgreSQL, Docker, and REST APIs.
- Hands-on production experience with LangGraph and Kubernetes.

Preferred Requirements:
- Sentence Transformers / semantic embeddings, Redis caching, and CI/CD pipelines.

Project Expectations:
- Delivered end-to-end multi-agent, semantic retrieval, or Kubernetes-orchestrated API platforms.

Education:
- Bachelor's degree in Computer Science, Software Engineering, or equivalent technical discipline.`;

export function DynamicRerankPanel({
  evaluation,
  rerankJdState,
  onChangeRerankJd,
  onTriggerRerank,
  reranking,
  rerankError,
  rankingsData,
  candidatesById,
  versionsHistory,
  selectedVersion,
  onSelectVersion,
}) {
  const comparisonRows = useMemo(() => {
    if (!rankingsData || !rankingsData.previousRankings) return [];
    const changesById = new Map(
      (rankingsData.changes || []).map((c) => [c.candidateId, c])
    );
    const prevById = new Map(
      (rankingsData.previousRankings || []).map((p) => [p.candidateId, p])
    );

    return (rankingsData.rankings || []).map((curr) => {
      const ch = changesById.get(curr.candidateId);
      const prev = prevById.get(curr.candidateId);
      const cand = candidatesById[curr.candidateId];
      return {
        candidateId: curr.candidateId,
        name: cand?.profile?.name || curr.candidateId,
        previousRank: ch?.previousRank ?? prev?.rank ?? null,
        newRank: ch?.currentRank ?? curr.rank,
        rankDelta: ch?.rankDelta ?? (prev ? prev.rank - curr.rank : null),
        previousScore: ch?.previousScore ?? prev?.score ?? null,
        newScore: ch?.currentScore ?? curr.score,
        scoreDelta: ch?.scoreDelta ?? (prev ? Number((curr.score - prev.score).toFixed(2)) : null),
        reasons: ch?.reasons || [],
      };
    });
  }, [rankingsData, candidatesById]);

  const requirementDiff = useMemo(() => {
    if (!rankingsData?.previousRequirements || !rankingsData?.requirements) return [];
    const prev = rankingsData.previousRequirements;
    const curr = rankingsData.requirements;
    const diffs = [];

    const prevMand = prev.mandatorySkills.map((s) => s.text).join(', ');
    const currMand = curr.mandatorySkills.map((s) => s.text).join(', ');
    if (prevMand !== currMand) {
      diffs.push({ label: 'Mandatory Skills', before: prevMand || 'None', after: currMand || 'None' });
    }

    const prevPref = prev.preferredSkills.map((s) => s.text).join(', ');
    const currPref = curr.preferredSkills.map((s) => s.text).join(', ');
    if (prevPref !== currPref) {
      diffs.push({ label: 'Preferred Skills', before: prevPref || 'None', after: currPref || 'None' });
    }

    const prevExp = prev.relevantExperience?.minimumMonths ?? null;
    const currExp = curr.relevantExperience?.minimumMonths ?? null;
    if (prevExp !== currExp) {
      diffs.push({
        label: 'Min Relevant Experience',
        before: prevExp !== null ? `${prevExp} mo` : 'None',
        after: currExp !== null ? `${currExp} mo` : 'None',
      });
    }
    return diffs;
  }, [rankingsData]);

  const chartData = useMemo(
    () =>
      comparisonRows.map((r) => ({
        name: r.name.length > 14 ? `${r.name.slice(0, 14)}…` : r.name,
        Previous: r.previousScore ?? 0,
        Updated: r.newScore,
      })),
    [comparisonRows]
  );

  if (!evaluation) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-20 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-orange-200 bg-[#fff7ed]">
            <GitCompare className="h-6 w-6 text-[#1c1917]/50" />
          </div>
          <h2 className="mt-4 font-serif text-2xl italic text-[#1c1917]">Complete an Initial Evaluation First</h2>
          <p className="mt-2 max-w-md text-xs text-[#1c1917]/60">
            Dynamic reranking reuses validated candidate profiles and embeddings from SQLite without reparsing or re-uploading resumes.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#ea580c]">
            Versioned Reranking
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#1c1917]">
            Dynamic JD <span className="font-serif italic font-normal text-orange-700">Reranking & Diff</span>
          </h1>
          <p className="mt-1 text-xs text-[#1c1917]/60">
            Modify requirements or weights for <span className="font-mono text-[#1c1917]">{evaluation.evaluationId}</span> without re-uploading resumes.
          </p>
        </div>

        {versionsHistory.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#1c1917]/60">Inspect Version:</span>
            {versionsHistory.map((v) => (
              <button
                key={v.version}
                type="button"
                onClick={() => onSelectVersion(v.version)}
                className={`rounded-full border px-3 py-1 font-mono text-xs transition-colors ${
                  selectedVersion === v.version
                    ? 'hg-paper-pill border-transparent font-semibold'
                    : 'border-orange-200 bg-[#fff7ed] text-[#1c1917]/75 hover:bg-[#ffedd5]'
                }`}
              >
                v{v.version}
              </button>
            ))}
          </div>
        )}
      </div>

      {rerankError && (
        <Alert variant="destructive">
          <AlertTitle>Reranking Failed</AlertTitle>
          <AlertDescription>{rerankError}</AlertDescription>
        </Alert>
      )}

      <JobDescriptionEditor
        jdState={rerankJdState}
        onChange={onChangeRerankJd}
        onStartEvaluation={onTriggerRerank}
        canStart={evaluation.status === 'completed' && rerankJdState.description.trim().length > 0}
        submitting={reranking}
        submitLabel={`Rerank from v${evaluation.version} (Reuse Cached Profiles)`}
        onLoadSampleJd={() =>
          onChangeRerankJd({
            description: REVISED_BENCHMARK_JD,
            overrides: {
              ...rerankJdState.overrides,
              mandatorySkills: [
                'Python',
                'FastAPI',
                'PostgreSQL',
                'Docker',
                'REST APIs',
                'LangGraph',
                'Kubernetes',
              ],
              preferredSkills: ['Sentence Transformers', 'Redis', 'CI/CD'],
              minimumRelevantMonths: 24,
              education: ['Bachelor of Science in Computer Science'],
            },
            weights: {
              mandatorySkills: 30,
              relevantExperience: 15,
              preferredSkills: 30,
              relevantProjects: 20,
              education: 5,
            },
          })
        }
      />

      {comparisonRows.length > 0 && (
        <>
          {requirementDiff.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  Changed Requirements (v{rankingsData.evaluation.previousVersion} → v{rankingsData.evaluation.version})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {requirementDiff.map((d) => (
                  <div key={d.label} className="grid items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 md:grid-cols-12">
                    <span className="font-semibold text-[#1c1917] md:col-span-3">{d.label}</span>
                    <span className="text-[#1c1917]/65 line-through md:col-span-4">{d.before}</span>
                    <ArrowRight className="hidden h-3.5 w-3.5 text-[#ea580c] md:col-span-1 md:block" />
                    <span className="font-medium text-orange-700 md:col-span-4">{d.after}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Mobile Comparison Cards */}
          <div className="space-y-3 md:hidden">
            {comparisonRows.map((row) => (
              <Card key={`mob-cmp-${row.candidateId}`}>
                <CardContent className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#1c1917]">{row.name}</div>
                      <div className="font-mono text-[10px] text-[#1c1917]/65">{row.candidateId}</div>
                    </div>
                    <Badge variant={row.rankDelta > 0 ? 'success' : row.rankDelta < 0 ? 'destructive' : 'outline'}>
                      {row.rankDelta > 0 ? `+${row.rankDelta}` : row.rankDelta ?? 0} rank
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-[#1c1917]/60">
                      Was #{row.previousRank ?? '—'} ({row.previousScore !== null ? row.previousScore.toFixed(2) : '—'})
                    </span>
                    <span className="font-bold text-orange-800">
                      Now #{row.newRank} ({row.newScore.toFixed(2)})
                    </span>
                  </div>
                  {row.reasons.map((rs, i) => (
                    <div key={i} className="rounded-lg border border-stone-200 bg-stone-50 p-2 text-[11px]">
                      <span className="font-semibold">{rs.kind}:</span> {rs.summary}
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="hidden overflow-hidden md:block">
            <CardHeader>
              <CardTitle className="text-sm">
                Side-by-Side Ranking Comparison (v{rankingsData.evaluation.previousVersion} vs v{rankingsData.evaluation.version})
              </CardTitle>
              <CardDescription>
                Shows rank deltas, score changes, and backend evidence-based movement reasons.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-y border-stone-200 bg-stone-50 text-[11px] uppercase tracking-wider text-[#1c1917]/55">
                    <tr>
                      <th className="px-4 py-2.5">Candidate</th>
                      <th className="px-4 py-2.5">Original Rank</th>
                      <th className="px-4 py-2.5">Updated Rank</th>
                      <th className="px-4 py-2.5">Rank Delta</th>
                      <th className="px-4 py-2.5">Score Change</th>
                      <th className="px-4 py-2.5">Evidence-Based Movement Reasons</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {comparisonRows.map((row) => (
                      <tr key={row.candidateId} className="hover:bg-white/80">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#1c1917]">{row.name}</div>
                          <div className="font-mono text-[10px] text-[#1c1917]/65">{row.candidateId}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[#1c1917]/60">
                          {row.previousRank !== null ? `#${row.previousRank}` : '—'} (
                          {row.previousScore !== null ? row.previousScore.toFixed(2) : '—'})
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-orange-700">
                          #{row.newRank} ({row.newScore.toFixed(2)})
                        </td>
                        <td className="px-4 py-3">
                          {row.rankDelta > 0 ? (
                            <Badge variant="success" className="font-mono">
                              <ArrowUp className="h-3 w-3" />+{row.rankDelta}
                            </Badge>
                          ) : row.rankDelta < 0 ? (
                            <Badge variant="destructive" className="font-mono">
                              <ArrowDown className="h-3 w-3" />
                              {row.rankDelta}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="font-mono">
                              <Minus className="h-3 w-3" />0
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono">
                          <span
                            className={
                              row.scoreDelta > 0
                                ? 'text-emerald-700'
                                : row.scoreDelta < 0
                                ? 'text-rose-700'
                                : 'text-[#1c1917]/65'
                            }
                          >
                            {row.scoreDelta > 0 ? `+${row.scoreDelta.toFixed(2)}` : row.scoreDelta?.toFixed(2)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {row.reasons.length === 0 ? (
                            <span className="text-[#1c1917]/60">No material change</span>
                          ) : (
                            <ul className="space-y-1">
                              {row.reasons.map((rs, i) => (
                                <li key={i} className="text-[11px] text-[#1c1917]/80">
                                  <Badge variant="outline" className="mr-1.5 text-[10px]">
                                    {rs.kind}
                                  </Badge>
                                  {rs.summary}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <RefreshCw className="h-4 w-4 text-[#ea580c]" />
                Score Shift Visualization
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(217,179,140,0.28)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#57534e' }} angle={-20} textAnchor="end" height={60} interval={0} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#57534e' }} />
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(val) => `${Number(val).toFixed(2)} / 100`} />
                    <Legend verticalAlign="top" height={34} wrapperStyle={{ fontSize: 12, color: '#1c1917' }} />
                    <Bar dataKey="Previous" name={`v${rankingsData.evaluation.previousVersion}`} fill="#d6d3d1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Updated" name={`v${rankingsData.evaluation.version}`} fill="#ea580c" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
