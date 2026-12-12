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

const DARK_TOOLTIP_STYLE = {
  backgroundColor: '#0a1020',
  border: '1px solid rgba(255,255,255,0.16)',
  borderRadius: '12px',
  color: '#f1f5fb',
  fontSize: '12px',
};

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
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/[0.04]">
            <GitCompare className="h-6 w-6 text-[#f1f5fb]/50" />
          </div>
          <h2 className="mt-4 font-serif text-2xl italic text-[#f1f5fb]">Complete an Initial Evaluation First</h2>
          <p className="mt-2 max-w-md text-xs text-[#f1f5fb]/60">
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
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#38bdf8]">
            Versioned Reranking
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#f1f5fb]">
            Dynamic JD <span className="font-serif italic font-normal text-[#bae6fd]">Reranking & Diff</span>
          </h1>
          <p className="mt-1 text-xs text-[#f1f5fb]/60">
            Modify requirements or weights for <span className="font-mono text-[#f1f5fb]">{evaluation.evaluationId}</span> without re-uploading resumes.
          </p>
        </div>

        {versionsHistory.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#f1f5fb]/60">Inspect Version:</span>
            {versionsHistory.map((v) => (
              <button
                key={v.version}
                type="button"
                onClick={() => onSelectVersion(v.version)}
                className={`rounded-full border px-3 py-1 font-mono text-xs transition-colors ${
                  selectedVersion === v.version
                    ? 'hg-paper-pill border-transparent font-semibold'
                    : 'border-white/15 bg-white/[0.04] text-[#f1f5fb]/75 hover:bg-white/[0.08]'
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
                  <div key={d.label} className="grid items-center gap-2 rounded-xl border border-sky-200/12 bg-white/[0.03] p-3 md:grid-cols-12">
                    <span className="font-semibold text-[#f1f5fb] md:col-span-3">{d.label}</span>
                    <span className="text-[#f1f5fb]/45 line-through md:col-span-4">{d.before}</span>
                    <ArrowRight className="hidden h-3.5 w-3.5 text-[#38bdf8] md:col-span-1 md:block" />
                    <span className="font-medium text-sky-300 md:col-span-4">{d.after}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <Card className="overflow-hidden">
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
                  <thead className="border-y border-sky-200/12 bg-white/[0.03] text-[11px] uppercase tracking-wider text-[#f1f5fb]/55">
                    <tr>
                      <th className="px-4 py-2.5">Candidate</th>
                      <th className="px-4 py-2.5">Original Rank</th>
                      <th className="px-4 py-2.5">Updated Rank</th>
                      <th className="px-4 py-2.5">Rank Delta</th>
                      <th className="px-4 py-2.5">Score Change</th>
                      <th className="px-4 py-2.5">Evidence-Based Movement Reasons</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {comparisonRows.map((row) => (
                      <tr key={row.candidateId} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#f1f5fb]">{row.name}</div>
                          <div className="font-mono text-[10px] text-[#f1f5fb]/45">{row.candidateId}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[#f1f5fb]/60">
                          {row.previousRank !== null ? `#${row.previousRank}` : '—'} (
                          {row.previousScore !== null ? row.previousScore.toFixed(2) : '—'})
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-[#bae6fd]">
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
                                ? 'text-emerald-300'
                                : row.scoreDelta < 0
                                ? 'text-rose-300'
                                : 'text-[#f1f5fb]/45'
                            }
                          >
                            {row.scoreDelta > 0 ? `+${row.scoreDelta.toFixed(2)}` : row.scoreDelta?.toFixed(2)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {row.reasons.length === 0 ? (
                            <span className="text-[#f1f5fb]/40">No material change</span>
                          ) : (
                            <ul className="space-y-1">
                              {row.reasons.map((rs, i) => (
                                <li key={i} className="text-[11px] text-[#f1f5fb]/80">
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
                <RefreshCw className="h-4 w-4 text-[#38bdf8]" />
                Score Shift Visualization
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(226,235,248,0.08)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'rgba(226,235,248,0.65)' }} angle={-20} textAnchor="end" height={52} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'rgba(226,235,248,0.65)' }} />
                    <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 12, color: '#f1f5fb' }} />
                    <Bar dataKey="Previous" name={`v${rankingsData.evaluation.previousVersion}`} fill="rgba(226,235,248,0.28)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Updated" name={`v${rankingsData.evaluation.version}`} fill="#2dd4bf" radius={[4, 4, 0, 0]} />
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
