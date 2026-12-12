import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import {
  ALLOWED_RESUME_EXTENSIONS,
  MAX_RESUME_FILE_BYTES,
  MAX_RESUMES_BATCH,
  MIN_RECOMMENDED_RESUMES,
} from '@/api/contract';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

function getExtension(filename) {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx).toLowerCase() : '';
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ResumeUploadZone({
  files,
  onFilesChange,
  uploadProgress,
  uploading,
  uploadedDocuments,
  uploadError,
  disabled,
}) {
  const inputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [validationMessages, setValidationMessages] = useState([]);

  const duplicateNames = useMemo(() => {
    const counts = new Map();
    const dupes = new Set();
    for (const item of files) {
      const key = `${item.file.name.toLowerCase()}::${item.file.size}`;
      counts.set(key, (counts.get(key) || 0) + 1);
      if (counts.get(key) > 1) dupes.add(item.id);
    }
    for (const item of files) {
      const key = `${item.file.name.toLowerCase()}::${item.file.size}`;
      if (counts.get(key) > 1) dupes.add(item.id);
    }
    return dupes;
  }, [files]);

  const addCandidateFiles = (incomingList) => {
    const incoming = Array.from(incomingList || []);
    if (incoming.length === 0) return;

    const errors = [];
    const next = [...files];

    for (const file of incoming) {
      if (next.length >= MAX_RESUMES_BATCH) {
        errors.push(`Maximum batch size is ${MAX_RESUMES_BATCH} resumes. "${file.name}" was skipped.`);
        continue;
      }
      const ext = getExtension(file.name);
      if (!ALLOWED_RESUME_EXTENSIONS.includes(ext)) {
        errors.push(`Unsupported format for "${file.name}". Only PDF, DOCX, and TXT are accepted.`);
        continue;
      }
      if (file.size === 0) {
        errors.push(`"${file.name}" is empty (0 bytes) and cannot be parsed.`);
        continue;
      }
      if (file.size > MAX_RESUME_FILE_BYTES) {
        errors.push(`"${file.name}" exceeds the 10 MiB per-file limit.`);
        continue;
      }
      next.push({
        id: `${file.name}_${file.size}_${file.lastModified}_${Math.random().toString(36).slice(2, 7)}`,
        file,
      });
    }

    setValidationMessages(errors);
    onFilesChange(next);
  };

  const removeFile = (id) => {
    onFilesChange(files.filter((item) => item.id !== id));
  };

  const clearAll = () => {
    setValidationMessages([]);
    onFilesChange([]);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    if (disabled || uploading) return;
    addCandidateFiles(e.dataTransfer?.files);
  };

  const countWarning =
    files.length > 0 && files.length < MIN_RECOMMENDED_RESUMES
      ? `Recommended batch size is ${MIN_RECOMMENDED_RESUMES}–${MAX_RESUMES_BATCH} resumes (currently ${files.length}). You can still run evaluation, or add ${MIN_RECOMMENDED_RESUMES - files.length} more.`
      : null;

  return (
    <Card>
      <CardHeader className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:gap-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <span className="font-mono text-xs text-[#ea580c]">01</span>
            <span>Bulk Resume Intake</span>
          </CardTitle>
          <CardDescription>
            Drag and drop 10–20 candidate resumes in PDF, DOCX, or UTF-8 TXT (max 10 MiB each).
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={files.length >= MIN_RECOMMENDED_RESUMES ? 'success' : 'secondary'}>
            {files.length} / {MAX_RESUMES_BATCH} selected
          </Badge>
          {files.length > 0 && !uploading && (
            <Button type="button" variant="ghost" size="sm" onClick={clearAll}>
              Clear all
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div
          role="button"
          tabIndex={0}
          aria-label="Drop resume files or click to browse"
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled && !uploading) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => !disabled && !uploading && inputRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !disabled && !uploading) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-9 text-center transition-all ${
            dragActive
              ? 'border-orange-400 bg-[#fed7aa]/[0.08]'
              : 'border-orange-200 bg-white/80 hover:border-orange-300 hover:bg-[#fff7ed]'
          } ${disabled || uploading ? 'pointer-events-none opacity-55' : ''}`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-orange-200 bg-[#ffedd5]">
            <UploadCloud className="h-5 w-5 text-orange-700" />
          </div>
          <p className="mt-3 text-sm font-medium text-[#1c1917]">
            Drop resume batch here, or{' '}
            <span className="font-serif italic text-orange-700 underline decoration-white/30 underline-offset-4">
              browse files
            </span>
          </p>
          <p className="mt-1 text-xs text-[#1c1917]/55">
            Accepts .pdf, .docx, .txt · Atomic batch upload via POST /api/resumes/upload
          </p>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt"
            className="hidden"
            data-testid="resume-file-input"
            onChange={(e) => {
              addCandidateFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {uploading && (
          <div className="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50 p-3">
            <div className="flex items-center justify-between text-xs font-medium text-[#1c1917]">
              <span>Uploading {files.length} resumes to backend...</span>
              <span className="font-mono text-[#ea580c]">{uploadProgress}%</span>
            </div>
            <Progress value={uploadProgress} />
          </div>
        )}

        {validationMessages.length > 0 && (
          <Alert variant="destructive">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <AlertTitle>File Validation Issues</AlertTitle>
              <AlertDescription>
                <ul className="list-disc pl-4">
                  {validationMessages.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              </AlertDescription>
            </div>
          </Alert>
        )}

        {uploadError && (
          <Alert variant="destructive">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <AlertTitle>Upload Error</AlertTitle>
              <AlertDescription>{uploadError}</AlertDescription>
            </div>
          </Alert>
        )}

        {duplicateNames.size > 0 && (
          <Alert variant="warning">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <AlertTitle>Duplicate File Warning</AlertTitle>
              <AlertDescription>
                Identical filename and size detected in the batch. Remove duplicates before running evaluation to avoid redundant candidate records.
              </AlertDescription>
            </div>
          </Alert>
        )}

        {countWarning && (
          <Alert variant="info">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <AlertTitle>Batch Size Notice</AlertTitle>
              <AlertDescription>{countWarning}</AlertDescription>
            </div>
          </Alert>
        )}

        {uploadedDocuments.length > 0 && (
          <Alert variant="success">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <AlertTitle>Uploaded to Backend Storage</AlertTitle>
              <AlertDescription>
                {uploadedDocuments.length} document IDs persisted and ready for evaluation.
              </AlertDescription>
            </div>
          </Alert>
        )}

        {files.length > 0 && (
          <>
            {/* Mobile File Cards */}
            <div className="space-y-2 sm:hidden">
              {files.map((item, idx) => {
                const ext = getExtension(item.file.name).replace('.', '').toUpperCase();
                const isDupe = duplicateNames.has(item.id);
                const stored = uploadedDocuments[idx];
                return (
                  <div
                    key={`mob-file-${item.id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white p-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-medium text-[#1c1917]">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                        <span className="truncate">{item.file.name}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {ext}
                        </Badge>
                        <span className="font-mono text-[11px] text-stone-500">
                          {formatBytes(item.file.size)}
                        </span>
                        {isDupe ? (
                          <Badge variant="warning">Duplicate</Badge>
                        ) : stored ? (
                          <Badge variant="success">Stored</Badge>
                        ) : (
                          <Badge variant="secondary">Queued</Badge>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFile(item.id)}
                      disabled={uploading}
                      aria-label={`Remove ${item.file.name}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Desktop File Table */}
            <div className="hidden max-h-72 overflow-y-auto rounded-xl border border-stone-200 bg-white sm:block">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-stone-200 bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Filename</th>
                    <th className="px-3 py-2.5">Format</th>
                    <th className="px-3 py-2.5">Size</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {files.map((item, idx) => {
                    const ext = getExtension(item.file.name).replace('.', '').toUpperCase();
                    const isDupe = duplicateNames.has(item.id);
                    const stored = uploadedDocuments[idx];
                    return (
                      <tr key={item.id} className="hover:bg-stone-50">
                        <td className="px-3 py-2 font-mono text-stone-500">{idx + 1}</td>
                        <td className="max-w-[220px] truncate px-3 py-2 font-medium text-[#1c1917]">
                          <span className="inline-flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                            <span className="truncate">{item.file.name}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {ext}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 font-mono text-stone-500">
                          {formatBytes(item.file.size)}
                        </td>
                        <td className="px-3 py-2">
                          {isDupe ? (
                            <Badge variant="warning">Duplicate</Badge>
                          ) : stored ? (
                            <Badge variant="success">Stored ({stored.id})</Badge>
                          ) : (
                            <Badge variant="secondary">Queued</Badge>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeFile(item.id)}
                            disabled={uploading}
                            aria-label={`Remove ${item.file.name}`}
                            className="rounded-full p-1.5 text-stone-500 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
