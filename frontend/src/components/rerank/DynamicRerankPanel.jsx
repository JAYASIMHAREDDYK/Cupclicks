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
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <GitCompare className="h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-semibold text-slate-800">Complete an Initial Evaluation First</h2>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            Dynamic reranking reuses validated candidate profiles and embeddings from SQLite without reparsing or re-uploading resumes.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Dynamic JD Reranking & Version Diff
          </h1>
          <p className="text-sm text-muted-foreground">
            Modify requirements or weights for <span className="font-mono">{evaluation.evaluationId}</span> without re-uploading resumes.
          </p>
        </div>

        {versionsHistory.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-600">Inspect Version:</span>
            {versionsHistory.map((v) => (
              <button
                key={v.version}
                type="button"
                onClick={() => onSelectVersion(v.version)}
                className={`rounded-md border px-2.5 py-1 font-mono text-xs ${
                  selectedVersion === v.version
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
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
                  <div key={d.label} className="grid items-center gap-2 rounded border bg-slate-50 p-2.5 md:grid-cols-12">
                    <span className="font-semibold text-slate-700 md:col-span-3">{d.label}</span>
                    <span className="text-slate-500 line-through md:col-span-4">{d.before}</span>
                    <ArrowRight className="hidden h-3.5 w-3.5 text-slate-400 md:col-span-1 md:block" />
                    <span className="font-medium text-blue-700 md:col-span-4">{d.after}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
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
                  <thead className="border-y bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Candidate</th>
                      <th className="px-4 py-2.5">Original Rank</th>
                      <th className="px-4 py-2.5">Updated Rank</th>
                      <th className="px-4 py-2.5">Rank Delta</th>
                      <th className="px-4 py-2.5">Score Change</th>
                      <th className="px-4 py-2.5">Evidence-Based Movement Reasons</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {comparisonRows.map((row) => (
                      <tr key={row.candidateId}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{row.name}</div>
                          <div className="font-mono text-[10px] text-slate-500">{row.candidateId}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600">
                          {row.previousRank !== null ? `#${row.previousRank}` : '—'} (
                          {row.previousScore !== null ? row.previousScore.toFixed(2) : '—'})
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-slate-900">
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
                                : 'text-slate-500'
                            }
                          >
                            {row.scoreDelta > 0 ? `+${row.scoreDelta.toFixed(2)}` : row.scoreDelta?.toFixed(2)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {row.reasons.length === 0 ? (
                            <span className="text-slate-400">No material change</span>
                          ) : (
                            <ul className="space-y-1">
                              {row.reasons.map((rs, i) => (
                                <li key={i} className="text-[11px] text-slate-700">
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
                <RefreshCw className="h-4 w-4 text-blue-600" />
                Score Shift Visualization
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-20} textAnchor="end" height={52} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Previous" name={`v${rankingsData.evaluation.previousVersion}`} fill="#94a3b8" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Updated" name={`v${rankingsData.evaluation.version}`} fill="#2563eb" radius={[3, 3, 0, 0]} />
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
