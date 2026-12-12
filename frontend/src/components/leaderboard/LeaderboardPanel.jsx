import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  ExternalLink,
  Minus,
  Search,
  Trophy,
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
import { formatRuntimeFailure } from '@/api/errors';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatMonthsAsYears } from '@/lib/utils';

export function LeaderboardPanel({
  rankingsData,
  candidatesById,
  documentsById,
  onSelectCandidate,
  onExportAllPdf,
  exportingPdf,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortField, setSortField] = useState('rank');
  const [sortDir, setSortDir] = useState('asc');

  const rows = useMemo(() => {
    if (!rankingsData) return [];

    const prevMap = new Map(
      (rankingsData.previousRankings || []).map((p) => [p.candidateId, p])
    );
    const changeMap = new Map(
      (rankingsData.changes || []).map((c) => [c.candidateId, c])
    );

    const mapped = (rankingsData.rankings || []).map((r) => {
      const cand = candidatesById[r.candidateId];
      const doc = documentsById[cand?.documentId || r.candidateId];
      const prev = prevMap.get(r.candidateId);
      const change = changeMap.get(r.candidateId);
      const previousRank = change?.previousRank ?? prev?.rank ?? null;
      const rankMovement =
        change?.rankDelta !== undefined && change?.rankDelta !== null
          ? change.rankDelta
          : previousRank !== null
          ? previousRank - r.rank
          : null;

      const mandatoryCoverage =
        r.breakdown?.mandatorySkills?.applicable && r.breakdown?.mandatorySkills?.rawFraction !== null
          ? Math.round(r.breakdown.mandatorySkills.rawFraction * 100)
          : null;

      return {
        candidateId: r.candidateId,
        displayName: cand?.profile?.name || doc?.filename || r.candidateId,
        filename: doc?.filename || null,
        rank: r.rank,
        previousRank,
        rankMovement,
        score: r.score,
        mandatoryCoverage,
        relevantExperienceMonths: r.matches?.relevantExperienceMonths ?? null,
        missingInfoCount: cand?.profile?.missingInformation?.length ?? null,
        status: cand?.status || 'validated',
        breakdown: r.breakdown,
      };
    });

    const filtered = mapped.filter((row) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const hit =
          row.displayName.toLowerCase().includes(q) ||
          row.candidateId.toLowerCase().includes(q) ||
          (row.filename && row.filename.toLowerCase().includes(q));
        if (!hit) return false;
      }
      if (statusFilter === 'missing_info' && !(row.missingInfoCount > 0)) return false;
      if (statusFilter === 'high_match' && row.score < 70) return false;
      return true;
    });

    filtered.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      const va = a[sortField];
      const vb = b[sortField];
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      if (typeof va === 'string') return va.localeCompare(vb) * mul;
      return (va - vb) * mul;
    });

    return filtered;
  }, [rankingsData, candidatesById, documentsById, search, statusFilter, sortField, sortDir]);

  const chartData = useMemo(() => {
    return rows.slice(0, 15).map((r) => ({
      name: r.displayName.length > 14 ? `${r.displayName.slice(0, 14)}…` : r.displayName,
      Mandatory: r.breakdown?.mandatorySkills?.points || 0,
      Experience: r.breakdown?.relevantExperience?.points || 0,
      Preferred: r.breakdown?.preferredSkills?.points || 0,
      Projects: r.breakdown?.relevantProjects?.points || 0,
      Education: r.breakdown?.education?.points || 0,
    }));
  }, [rows]);

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'rank' ? 'asc' : 'desc');
    }
  };

  if (!rankingsData) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <Trophy className="h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-semibold text-slate-800">No Completed Ranking Snapshot</h2>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            Run an evaluation from Intake & JD. Rankings are computed deterministically by the backend Python Ranking Agent and appear here once complete.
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
            Evidence-Based Candidate Leaderboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Backend-computed ranking snapshot for{' '}
            <span className="font-mono">{rankingsData.evaluation.evaluationId}</span> (v
            {rankingsData.evaluation.version}). Zero client-side rank recalculation.
          </p>
        </div>

        <Button type="button" onClick={onExportAllPdf} disabled={exportingPdf}>
          <Download className="h-4 w-4" />
          {exportingPdf ? 'Generating PDF...' : 'Export All Reports (PDF)'}
        </Button>
      </div>

      {rankingsData.candidateFailures?.length > 0 && (
        <Alert variant="warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <AlertTitle>
              {rankingsData.candidateFailures.length} Candidate(s) Excluded Due to Extraction/Validation Failure
            </AlertTitle>
            <AlertDescription>
              <ul className="mt-1 space-y-1">
                {rankingsData.candidateFailures.map((f) => {
                  const formatted = formatRuntimeFailure(f.error);
                  return (
                    <li key={f.candidateId}>
                      <span className="font-mono font-semibold">{f.candidateId}</span> ({f.agent}):{' '}
                      {formatted?.title} — {formatted?.message}
                    </li>
                  );
                })}
              </ul>
            </AlertDescription>
          </div>
        </Alert>
      )}

      {/* Search & Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="relative min-w-[240px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search candidate name, ID, or filename..."
              className="pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `All Ranked (${rankingsData.rankings.length})` },
              { id: 'high_match', label: 'Score >= 70' },
              { id: 'missing_info', label: 'Has Missing Info' },
            ].map((f) => (
              <Button
                key={f.id}
                type="button"
                size="sm"
                variant={statusFilter === f.id ? 'default' : 'outline'}
                onClick={() => setStatusFilter(f.id)}
              >
                {f.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Leaderboard Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <SortHeader label="Rank" field="rank" sortField={sortField} onSort={toggleSort} />
                <th className="px-4 py-3">Prev</th>
                <th className="px-4 py-3">Move</th>
                <SortHeader label="Candidate" field="displayName" sortField={sortField} onSort={toggleSort} />
                <SortHeader label="Overall Score" field="score" sortField={sortField} onSort={toggleSort} />
                <SortHeader label="Mandatory Skills" field="mandatoryCoverage" sortField={sortField} onSort={toggleSort} />
                <SortHeader label="Relevant Exp." field="relevantExperienceMonths" sortField={sortField} onSort={toggleSort} />
                <SortHeader label="Missing Info" field="missingInfoCount" sortField={sortField} onSort={toggleSort} />
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-muted-foreground">
                    No candidates match the active search or filter criteria.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.candidateId}
                    onClick={() => onSelectCandidate(row.candidateId)}
                    className="cursor-pointer transition-colors hover:bg-blue-50/40"
                  >
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">#{row.rank}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">
                      {row.previousRank !== null ? `#${row.previousRank}` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <MovementBadge delta={row.rankMovement} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{row.displayName}</div>
                      <div className="font-mono text-[10px] text-slate-500">{row.candidateId}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {row.score.toFixed(2)}
                      </span>
                      <span className="text-[10px] text-slate-400"> / 100</span>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {row.mandatoryCoverage !== null ? `${row.mandatoryCoverage}%` : 'N/A'}
                    </td>
                    <td className="px-4 py-3">
                      {formatMonthsAsYears(row.relevantExperienceMonths)}
                    </td>
                    <td className="px-4 py-3">
                      {row.missingInfoCount === null ? (
                        <span className="text-slate-400">Loading...</span>
                      ) : row.missingInfoCount === 0 ? (
                        <Badge variant="success">0</Badge>
                      ) : (
                        <Badge variant="warning">{row.missingInfoCount} flagged</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={row.status === 'validated' ? 'success' : 'secondary'}>
                        {row.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCandidate(row.candidateId);
                        }}
                      >
                        Inspect
                        <ExternalLink className="h-3 w-3" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Recharts Category Score Breakdown */}
      {chartData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Weighted Score Breakdown by Candidate</CardTitle>
            <CardDescription>
              Exact point contributions returned by the backend Ranking Agent (Mandatory Skills, Relevant Experience, Preferred Skills, Projects, Education).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 32 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-20} textAnchor="end" height={55} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Mandatory" stackId="score" fill="#2563eb" />
                  <Bar dataKey="Experience" stackId="score" fill="#0d9488" />
                  <Bar dataKey="Preferred" stackId="score" fill="#6366f1" />
                  <Bar dataKey="Projects" stackId="score" fill="#f59e0b" />
                  <Bar dataKey="Education" stackId="score" fill="#64748b" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function SortHeader({ label, field, sortField, onSort }) {
  const active = sortField === field;
  return (
    <th className="px-4 py-3">
      <button
        type="button"
        onClick={() => onSort(field)}
        className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-slate-600 hover:text-slate-900"
      >
        <span>{label}</span>
        <ArrowUpDown className={`h-3 w-3 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
      </button>
    </th>
  );
}

function MovementBadge({ delta }) {
  if (delta === null || delta === undefined) {
    return <span className="font-mono text-slate-400">—</span>;
  }
  if (delta > 0) {
    return (
      <Badge variant="success" className="font-mono">
        <ArrowUp className="h-3 w-3" />+{delta}
      </Badge>
    );
  }
  if (delta < 0) {
    return (
      <Badge variant="destructive" className="font-mono">
        <ArrowDown className="h-3 w-3" />
        {delta}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="font-mono text-slate-500">
      <Minus className="h-3 w-3" />0
    </Badge>
  );
}
