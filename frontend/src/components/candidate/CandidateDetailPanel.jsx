import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  FolderGit2,
  GraduationCap,
  HelpCircle,
  Quote,
  ShieldAlert,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CHART_TOOLTIP_STYLE, cn, formatMonthsAsYears } from '@/lib/utils';

export function CandidateDetailPanel({
  rankedList,
  selectedCandidateId,
  onSelectCandidate,
  candidate,
  candidatesById = {},
  report,
  loading,
  error,
  onDownloadPdf,
  downloadingPdf,
  evaluationId,
  version,
}) {
  const [highlightedEvidenceId, setHighlightedEvidenceId] = useState(null);

  const handleJumpToEvidence = (evId) => {
    setHighlightedEvidenceId(evId);
    const el = document.getElementById(`evidence-card-${evId}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const rankingEntry = useMemo(
    () => (rankedList || []).find((r) => r.candidateId === selectedCandidateId) || report?.ranking || null,
    [rankedList, selectedCandidateId, report]
  );

  const evidenceMap = useMemo(() => {
    const map = new Map();
    const list = candidate?.profile?.evidence || report?.evidence || [];
    for (const ev of list) map.set(ev.id, ev);
    return map;
  }, [candidate, report]);

  const employmentRelevanceMap = useMemo(() => {
    const map = new Map();
    for (const emp of rankingEntry?.matches?.employment || []) {
      map.set(emp.employmentId, emp);
    }
    return map;
  }, [rankingEntry]);

  const verifiedSkills = useMemo(
    () =>
      (rankingEntry?.matches?.skills || []).filter((s) =>
        ['exact', 'alias', 'contextual'].includes(s.matchType)
      ),
    [rankingEntry]
  );
  const transferableSkills = useMemo(
    () => (rankingEntry?.matches?.skills || []).filter((s) => s.matchType === 'transferable'),
    [rankingEntry]
  );
  const notEvidencedSkills = useMemo(
    () => (rankingEntry?.matches?.skills || []).filter((s) => s.matchType === 'not_evidenced'),
    [rankingEntry]
  );

  const breakdownChartData = useMemo(() => {
    const b = rankingEntry?.breakdown;
    if (!b) return [];
    return [
      { category: 'Mandatory', points: b.mandatorySkills.points, weight: b.mandatorySkills.effectiveWeight },
      { category: 'Experience', points: b.relevantExperience.points, weight: b.relevantExperience.effectiveWeight },
      { category: 'Preferred', points: b.preferredSkills.points, weight: b.preferredSkills.effectiveWeight },
      { category: 'Projects', points: b.relevantProjects.points, weight: b.relevantProjects.effectiveWeight },
      { category: 'Education', points: b.education.points, weight: b.education.effectiveWeight },
    ];
  }, [rankingEntry]);

  const downloadJsonReport = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hiregraph-report-${selectedCandidateId}-v${version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!selectedCandidateId) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-20 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-orange-200 bg-[#fff7ed]">
            <FileText className="h-6 w-6 text-[#1c1917]/50" />
          </div>
          <h2 className="mt-4 font-serif text-2xl italic text-[#1c1917]">Select a Candidate</h2>
          <p className="mt-2 max-w-md text-xs text-[#1c1917]/60">
            Choose a candidate from the Leaderboard to inspect structured extraction, verified evidence quotes, missing information, and evaluation reports.
          </p>
        </CardContent>
      </Card>
    );
  }

  const profile = candidate?.profile;
  const narrativeFailure = formatRuntimeFailure(report?.narrativeFailure);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#ea580c]">
              Candidate Dossier
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#1c1917]">
              {profile?.name || selectedCandidateId}
            </h1>
            <p className="mt-0.5 text-xs text-[#1c1917]/60">
              Candidate ID: <span className="font-mono text-[#1c1917]">{selectedCandidateId}</span>
              {rankingEntry && (
                <>
                  {' '}
                  · Rank <span className="font-mono font-semibold text-orange-700">#{rankingEntry.rank}</span> · Score{' '}
                  <span className="font-mono font-semibold text-[#10b981]">{rankingEntry.score.toFixed(2)}</span>
                </>
              )}
            </p>
          </div>

          {rankedList?.length > 1 && (
            <select
              aria-label="Switch candidate"
              value={selectedCandidateId}
              onChange={(e) => onSelectCandidate(e.target.value)}
              className="h-9 w-full max-w-full rounded-full border border-stone-200 bg-white px-3.5 text-xs font-medium text-[#1c1917] sm:w-auto"
            >
              {rankedList.map((r) => {
                const displayName = candidatesById?.[r.candidateId]?.profile?.name || r.candidateId;
                return (
                  <option key={r.candidateId} value={r.candidateId}>
                    #{r.rank} · {displayName} ({r.score.toFixed(1)})
                  </option>
                );
              })}
            </select>
          )}
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          {report && (
            <Button type="button" variant="outline" size="sm" onClick={downloadJsonReport} className="w-full sm:w-auto">
              <Download className="h-3.5 w-3.5" />
              Download Report JSON
            </Button>
          )}
          {evaluationId && (
            <Button type="button" size="sm" onClick={() => onDownloadPdf(selectedCandidateId)} disabled={downloadingPdf} className="w-full sm:w-auto">
              <Download className="h-3.5 w-3.5" />
              {downloadingPdf ? 'Downloading...' : 'Download PDF Report'}
            </Button>
          )}
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <AlertTitle>Failed to Load Candidate Details</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </div>
        </Alert>
      )}

      {loading && (
        <div className="hg-glass rounded-2xl p-6 text-xs text-[#1c1917]/60">
          Loading validated candidate profile and report...
        </div>
      )}

      {candidate?.error && (
        <Alert variant="destructive">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <AlertTitle>Extraction Error ({candidate.error.code})</AlertTitle>
            <AlertDescription>{candidate.error.message}</AlertDescription>
          </div>
        </Alert>
      )}

      {profile && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-6 lg:col-span-7">
            <Tabs defaultValue="matches">
              <TabsList className="w-full justify-start overflow-x-auto">
                <TabsTrigger value="matches">Skill & Experience Match</TabsTrigger>
                <TabsTrigger value="profile">Structured Resume</TabsTrigger>
                <TabsTrigger value="gaps">
                  Missing & Validation ({profile.missingInformation.length + profile.validationIssues.length})
                </TabsTrigger>
                <TabsTrigger value="report">Evaluation Report</TabsTrigger>
              </TabsList>

              <TabsContent value="matches" className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <SkillBucketCard
                    title="Verified Matches"
                    icon={CheckCircle2}
                    variant="success"
                    items={verifiedSkills}
                    emptyText="No verified matches."
                    onSelectEvidence={handleJumpToEvidence}
                  />
                  <SkillBucketCard
                    title="Transferable Skills"
                    icon={HelpCircle}
                    variant="warning"
                    items={transferableSkills}
                    emptyText="No transferable skills identified."
                    onSelectEvidence={handleJumpToEvidence}
                  />
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Skills Not Evidenced ({notEvidencedSkills.length})
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1.5 text-xs">
                      {notEvidencedSkills.length === 0 ? (
                        <p className="text-[#1c1917]/55">All required skills evidenced.</p>
                      ) : (
                        notEvidencedSkills.map((s) => (
                          <div key={s.requirementId} className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/90 px-2.5 py-1.5">
                            <span className="font-medium text-[#1c1917]">{s.requiredSkill}</span>
                            <Badge variant="outline" className="text-[10px]">{s.priority}</Badge>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>
                </div>

                {breakdownChartData.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">Score Breakdown vs Max Weight</CardTitle>
                      <CardDescription>
                        Relevant Experience Credited:{' '}
                        <span className="font-semibold text-[#1c1917]">
                          {formatMonthsAsYears(rankingEntry?.matches?.relevantExperienceMonths ?? null)}
                        </span>
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={breakdownChartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(217,179,140,0.28)" />
                            <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#57534e' }} />
                            <YAxis tick={{ fontSize: 11, fill: '#57534e' }} />
                            <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(val) => `${Number(val).toFixed(1)} pts`} />
                            <Legend verticalAlign="top" height={32} wrapperStyle={{ fontSize: 11, color: '#1c1917' }} />
                            <Bar dataKey="points" name="Earned Points" fill="#0f766e" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="weight" name="Effective Weight" fill="#fed7aa" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              <TabsContent value="profile" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <Briefcase className="h-4 w-4 text-orange-700" />
                      Employment History
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {profile.employment.length === 0 ? (
                      <p className="text-xs text-[#1c1917]/55">No employment records extracted.</p>
                    ) : (
                      profile.employment.map((emp) => {
                        const assessment = employmentRelevanceMap.get(emp.id);
                        return (
                          <div key={emp.id} className="rounded-xl border border-stone-200 bg-white/80 p-3 text-xs">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="font-semibold text-[#1c1917]">
                                  {emp.role ?? <UnknownNull />} — {emp.employer ?? <UnknownNull />}
                                </div>
                                <div className="mt-0.5 font-mono text-[11px] text-[#1c1917]/55">
                                  {emp.startDate ?? 'Unknown start'} →{' '}
                                  {emp.ongoing ? 'Present' : emp.endDate ?? 'Unknown end'} ·{' '}
                                  {emp.durationMonths !== null ? `${emp.durationMonths} mo` : 'Duration unknown (null)'}
                                </div>
                              </div>
                              {assessment && (
                                <Badge
                                  variant={
                                    assessment.relevance === 'relevant'
                                      ? 'success'
                                      : assessment.relevance === 'irrelevant'
                                        ? 'warning'
                                        : 'secondary'
                                  }
                                >
                                  {assessment.relevance}
                                  {assessment.creditedMonths !== null ? ` (${assessment.creditedMonths}m)` : ''}
                                </Badge>
                              )}
                            </div>
                            {emp.description && (
                              <p className="mt-2 text-[#1c1917]/75">{emp.description}</p>
                            )}
                            <EvidenceButtons ids={emp.evidenceIds} onSelect={handleJumpToEvidence} />
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                </Card>

                <div className="grid gap-4 md:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <FolderGit2 className="h-4 w-4 text-orange-600" />
                        Projects ({profile.projects.length})
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs">
                      {profile.projects.length === 0 ? (
                        <p className="text-[#1c1917]/55">None extracted.</p>
                      ) : (
                        profile.projects.map((p) => (
                          <div key={p.id} className="rounded-xl border border-stone-200 bg-white/80 p-2.5">
                            <div className="font-semibold text-[#1c1917]">{p.name ?? <UnknownNull />}</div>
                            {p.description && <p className="mt-1 text-[#1c1917]/70">{p.description}</p>}
                            <EvidenceButtons ids={p.evidenceIds} onSelect={handleJumpToEvidence} />
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <GraduationCap className="h-4 w-4 text-emerald-700" />
                        Education & Certifications
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs">
                      {profile.education.map((ed, i) => (
                        <div key={i} className="rounded-xl border border-stone-200 bg-white/80 p-2.5">
                          <div className="font-semibold text-[#1c1917]">
                            {ed.qualification ?? <UnknownNull />} {ed.fieldOfStudy ? `in ${ed.fieldOfStudy}` : ''}
                          </div>
                          <div className="text-[#1c1917]/55">{ed.institution ?? <UnknownNull />}</div>
                          <EvidenceButtons ids={ed.evidenceIds} onSelect={handleJumpToEvidence} />
                        </div>
                      ))}
                      {profile.certifications.map((cert, i) => (
                        <div key={i} className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 p-2">
                          <span className="flex items-center gap-1.5 font-medium text-[#1c1917]">
                            <Award className="h-3.5 w-3.5 text-[#ea580c]" />
                            {cert.name}
                          </span>
                          <span className="text-[#1c1917]/55">{cert.issuer ?? 'Issuer null'}</span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>

              <TabsContent value="gaps" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Missing Information (Not Stated / Incomplete / Contradictory)</CardTitle>
                    <CardDescription>
                      Distinguished explicitly from verified skills and validation errors. Unknown scalars remain null.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {profile.missingInformation.length === 0 ? (
                      <p className="text-emerald-700">No missing information flagged.</p>
                    ) : (
                      profile.missingInformation.map((m, idx) => (
                        <div key={idx} className="rounded-xl border border-amber-300 bg-[#fefce8] p-3">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-semibold text-amber-900">{m.field}</span>
                            <Badge variant="warning">{m.reason}</Badge>
                          </div>
                          <p className="mt-1 text-amber-900/85">{m.detail}</p>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Validation & Extraction Issues</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {profile.validationIssues.length === 0 ? (
                      <p className="text-emerald-700">All extracted claims passed validation against source text.</p>
                    ) : (
                      profile.validationIssues.map((v, idx) => (
                        <div key={idx} className="rounded-xl border border-rose-200 bg-rose-50/90 p-3">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-semibold text-rose-900">{v.field}</span>
                            <Badge variant="destructive">{v.reason}</Badge>
                          </div>
                          <p className="mt-1 text-rose-900/85">{v.detail}</p>
                          <EvidenceButtons ids={v.evidenceIds} onSelect={handleJumpToEvidence} />
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="report" className="space-y-4">
                {!report ? (
                  <Card>
                    <CardContent className="py-8 text-center text-xs text-[#1c1917]/55">
                      Report not available yet for this evaluation version.
                    </CardContent>
                  </Card>
                ) : (
                  <Card>
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <CardTitle className="text-sm">Human-Review Screening Report</CardTitle>
                          <CardDescription>
                            Generated {new Date(report.generatedAt).toLocaleString()}
                          </CardDescription>
                        </div>
                        <Badge variant={report.narrativeSource === 'codex' ? 'codex' : 'warning'}>
                          Narrative: {report.narrativeSource === 'codex' ? 'Codex Synthesis' : 'Deterministic Fallback'}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4 text-xs">
                      {narrativeFailure && (
                        <Alert variant="warning">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          <div>
                            <AlertTitle>Deterministic Fallback Used ({narrativeFailure.title})</AlertTitle>
                            <AlertDescription>{narrativeFailure.message}</AlertDescription>
                          </div>
                        </Alert>
                      )}

                      <div>
                        <h4 className="mb-2 font-semibold text-[#1c1917]">Verified Strengths</h4>
                        <div className="space-y-2">
                          {report.strengths.map((s, idx) => (
                            <div key={idx} className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-3">
                              <p className="text-[#1c1917]/90">{s.summary}</p>
                              <EvidenceButtons ids={s.evidenceIds} onSelect={handleJumpToEvidence} />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h4 className="mb-2 font-semibold text-[#1c1917]">Review Recommendations</h4>
                        <div className="space-y-2">
                          {report.recommendations.map((rec, idx) => (
                            <div key={idx} className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                              <p className="text-[#1c1917]/90">{rec.summary}</p>
                              <EvidenceButtons ids={rec.evidenceIds} onSelect={handleJumpToEvidence} />
                            </div>
                          ))}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>
            </Tabs>
          </div>

          <div className="min-w-0 lg:col-span-5">
            <Card className="lg:sticky lg:top-24">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Quote className="h-4 w-4 text-[#ea580c]" />
                  Evidence & Resume Excerpt Viewer
                </CardTitle>
                <CardDescription>
                  Click any evidence tag on the left to jump to its verbatim resume quote and page number.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 lg:max-h-[640px] lg:overflow-y-auto">
                {Array.from(evidenceMap.values()).length === 0 ? (
                  <p className="text-xs text-[#1c1917]/55">No evidence excerpts available.</p>
                ) : (
                  Array.from(evidenceMap.values()).map((ev) => {
                    const active = highlightedEvidenceId === ev.id;
                    return (
                      <div
                        key={ev.id}
                        id={`evidence-card-${ev.id}`}
                        className={cn(
                          'rounded-xl border p-3 text-xs transition-all',
                          active
                            ? 'border-orange-400 bg-[#ffedd5]/90 ring-2 ring-orange-300/70'
                            : 'border-stone-200 bg-white/80 hover:border-orange-300'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[#ea580c]">
                            {ev.id}
                          </span>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {ev.page !== null ? `Page ${ev.page}` : 'DOCX/TXT (no page)'}
                          </Badge>
                        </div>
                        <blockquote className="mt-2 border-l-2 border-orange-400/30 pl-2.5 italic leading-relaxed text-[#1c1917]/85">
                          “{ev.quote}”
                        </blockquote>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function UnknownNull() {
  return (
    <span className="rounded-full border border-stone-200 bg-[#fef9c3]/75 px-2 py-0.5 font-mono text-[10px] text-[#1c1917]/55">
      Unknown (null)
    </span>
  );
}

function EvidenceButtons({ ids, onSelect }) {
  if (!ids || ids.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => onSelect(id)}
          className="rounded-full border border-orange-300 bg-[#fff7ed] px-2 py-0.5 font-mono text-[10px] text-orange-800 transition-colors hover:bg-[#fed7aa]/60"
        >
          {id}
        </button>
      ))}
    </div>
  );
}

function SkillBucketCard({ title, icon: Icon, variant, items, emptyText, onSelectEvidence }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5 text-xs font-semibold text-[#1c1917]">
          <Icon className={`h-3.5 w-3.5 ${variant === 'success' ? 'text-emerald-700' : 'text-amber-800'}`} />
          {title} ({items.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-xs">
        {items.length === 0 ? (
          <p className="text-[#1c1917]/55">{emptyText}</p>
        ) : (
          items.map((item) => (
            <div key={item.requirementId} className="rounded-xl border border-stone-200 bg-white/80 p-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-[#1c1917]">{item.requiredSkill}</span>
                <Badge variant={variant} className="text-[10px]">
                  {item.matchType}
                </Badge>
              </div>
              {item.candidateSkill && (
                <div className="mt-1 text-[11px] text-[#1c1917]/65">
                  Matched as: <span className="font-medium text-[#1c1917]">{item.candidateSkill}</span>
                </div>
              )}
              <EvidenceButtons ids={item.evidenceIds} onSelect={onSelectEvidence} />
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
