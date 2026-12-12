import React, { useState } from 'react';
import { Play, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import { DEFAULT_WEIGHTS } from '@/api/contract';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const WEIGHT_LABELS = [
  { key: 'mandatorySkills', label: 'Mandatory Skills', defaultVal: 45 },
  { key: 'relevantExperience', label: 'Relevant Experience', defaultVal: 25 },
  { key: 'preferredSkills', label: 'Preferred Skills', defaultVal: 15 },
  { key: 'relevantProjects', label: 'Relevant Projects', defaultVal: 10 },
  { key: 'education', label: 'Education & Qualifications', defaultVal: 5 },
];

export function SkillTagInput({ label, values, onChange, placeholder }) {
  const [draft, setDraft] = useState('');

  const addTag = () => {
    const cleaned = draft.trim();
    if (!cleaned) return;
    const parts = cleaned
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const merged = [...values];
    for (const p of parts) {
      if (!merged.some((existing) => existing.toLowerCase() === p.toLowerCase())) {
        merged.push(p);
      }
    }
    onChange(merged);
    setDraft('');
  };

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-[#1c1917]/80">{label}</label>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addTag();
            }
          }}
          placeholder={placeholder}
          className="h-8 min-w-0 flex-1 text-xs"
        />
        <Button type="button" variant="outline" size="sm" onClick={addTag} className="shrink-0">
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {values.map((tag) => (
            <Badge key={tag} variant="secondary" className="gap-1 pr-1.5">
              <span>{tag}</span>
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                onClick={() => onChange(values.filter((t) => t !== tag))}
                className="rounded-full p-0.5 hover:bg-white/15"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

export function JobDescriptionEditor({
  jdState,
  onChange,
  onStartEvaluation,
  canStart,
  submitting,
  submitLabel = 'Start Multi-Agent Evaluation',
  showStartButton = true,
  onLoadSampleJd,
}) {
  const totalWeight = WEIGHT_LABELS.reduce((sum, w) => sum + Number(jdState.weights[w.key] || 0), 0);
  const allZeroWeights = totalWeight <= 0;

  const updateOverride = (key, value) => {
    onChange({
      ...jdState,
      overrides: {
        ...jdState.overrides,
        [key]: value,
      },
    });
  };

  const updateWeight = (key, rawVal) => {
    const val = Math.max(0, Math.min(100, Number(rawVal) || 0));
    onChange({
      ...jdState,
      weights: {
        ...jdState.weights,
        [key]: val,
      },
    });
  };

  const resetWeights = () => {
    onChange({
      ...jdState,
      weights: { ...DEFAULT_WEIGHTS },
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:gap-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <span className="font-mono text-xs text-[#ea580c]">02</span>
            <span>Job Description & Scoring Configuration</span>
          </CardTitle>
          <CardDescription>
            Provide raw JD text plus optional structured reviewer overrides and category weights.
          </CardDescription>
        </div>
        {onLoadSampleJd && (
          <Button type="button" variant="outline" size="sm" onClick={onLoadSampleJd}>
            <Sparkles className="h-3.5 w-3.5 text-[#ea580c]" />
            Load Benchmark JD
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="space-y-1.5">
          <label htmlFor="jd-raw-text" className="text-xs font-medium text-[#1c1917]/85">
            Raw Job Description <span className="text-rose-700">*</span>
          </label>
          <Textarea
            id="jd-raw-text"
            rows={7}
            value={jdState.description}
            onChange={(e) => onChange({ ...jdState, description: e.target.value })}
            placeholder="Paste the complete job description here. The Job Description Agent extracts structured requirements with verbatim quotes; fields below act as explicit reviewer overrides."
            className="font-sans text-xs leading-relaxed"
          />
          <div className="flex justify-between text-[11px] text-[#1c1917]/50">
            <span>Max 40,000 characters</span>
            <span className="font-mono">{jdState.description.length} chars</span>
          </div>
        </div>

        <div className="grid gap-4 rounded-2xl border border-stone-200 bg-stone-50/90 p-3.5 sm:p-4 md:grid-cols-2">
          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#1c1917]/75">
              Structured Requirement Overrides (Optional)
            </span>
            <span className="text-[11px] text-[#1c1917]/50">
              Leave blank to rely on Codex JD extraction
            </span>
          </div>

          <SkillTagInput
            label="Mandatory Skills Override"
            values={jdState.overrides.mandatorySkills}
            onChange={(v) => updateOverride('mandatorySkills', v)}
            placeholder="e.g. Python, FastAPI, PostgreSQL"
          />

          <SkillTagInput
            label="Preferred Skills Override"
            values={jdState.overrides.preferredSkills}
            onChange={(v) => updateOverride('preferredSkills', v)}
            placeholder="e.g. Docker, Kubernetes, Redis"
          />

          <div className="space-y-1.5">
            <label htmlFor="min-exp-months" className="text-xs font-medium text-[#1c1917]/80">
              Minimum Relevant Experience (Months)
            </label>
            <Input
              id="min-exp-months"
              type="number"
              min={0}
              max={1200}
              value={jdState.overrides.minimumRelevantMonths ?? ''}
              onChange={(e) =>
                updateOverride(
                  'minimumRelevantMonths',
                  e.target.value === '' ? null : Math.max(0, Number(e.target.value))
                )
              }
              placeholder="e.g. 36 (3 years)"
              className="h-8 text-xs"
            />
          </div>

          <SkillTagInput
            label="Education Requirements Override"
            values={jdState.overrides.education}
            onChange={(v) => updateOverride('education', v)}
            placeholder="e.g. B.S. in Computer Science"
          />

          <div className="md:col-span-2">
            <SkillTagInput
              label="Project Expectations Override"
              values={jdState.overrides.projectExpectations}
              onChange={(v) => updateOverride('projectExpectations', v)}
              placeholder="e.g. Production REST APIs, distributed systems"
            />
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-stone-200 bg-stone-50/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#1c1917]/85">
                Scoring Category Weights
              </span>
              <p className="text-[11px] text-[#1c1917]/55">
                Normalized automatically by Python Ranking Agent over applicable categories.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={totalWeight === 100 ? 'success' : allZeroWeights ? 'destructive' : 'info'}>
                Sum: {totalWeight}%
              </Badge>
              <Button type="button" variant="ghost" size="sm" onClick={resetWeights}>
                <RotateCcw className="h-3 w-3" />
                Reset 45/25/15/10/5
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {WEIGHT_LABELS.map((w) => (
              <div key={w.key} className="space-y-1">
                <label htmlFor={`weight-${w.key}`} className="block text-[11px] font-medium text-[#1c1917]/70">
                  {w.label}
                </label>
                <div className="flex items-center gap-1.5">
                  <Input
                    id={`weight-${w.key}`}
                    type="number"
                    min={0}
                    max={100}
                    value={jdState.weights[w.key]}
                    onChange={(e) => updateWeight(w.key, e.target.value)}
                    className="h-8 font-mono text-xs"
                  />
                  <span className="text-xs text-[#1c1917]/65">%</span>
                </div>
              </div>
            ))}
          </div>

          {allZeroWeights && (
            <Alert variant="destructive">
              <AlertDescription>
                At least one scoring category weight must be greater than zero.
              </AlertDescription>
            </Alert>
          )}
        </div>

        {showStartButton && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4">
            <p className="text-xs text-[#1c1917]/55">
              Starts parallel Resume Extraction & JD Analysis followed by Validation, Skill Matching, Deterministic Ranking, and Report Synthesis.
            </p>
            <Button
              type="button"
              size="lg"
              onClick={onStartEvaluation}
              disabled={!canStart || allZeroWeights || submitting}
              className="w-full sm:w-auto"
            >
              <Play className="h-4 w-4" />
              {submitting ? 'Launching Evaluation...' : submitLabel}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
