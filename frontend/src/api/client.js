import { ApiError } from './errors';
import { mockApi } from './mockAdapter';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');
export const IS_MOCK_MODE = String(import.meta.env.VITE_MOCK_MODE || 'false').toLowerCase() === 'true';

async function parseErrorResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      const payload = await response.json();
      if (payload && typeof payload === 'object') {
        // Health 503 returns Health schema with error: RuntimeFailure
        if (payload.error && payload.error.code && payload.cliInstalled !== undefined) {
          return { healthPayload: payload };
        }
        return {
          error: new ApiError({
            status: response.status,
            code: payload.code || 'internal_error',
            message: payload.message || `HTTP ${response.status}`,
            details: Array.isArray(payload.details) ? payload.details : [],
            retryable: response.status === 503 || response.status === 429,
          }),
        };
      }
    } catch {
      // fall through
    }
  }
  const text = await response.text().catch(() => '');
  return {
    error: new ApiError({
      status: response.status,
      code: 'internal_error',
      message: text || `Request failed with HTTP ${response.status}`,
    }),
  };
}

async function requestJson(path, options = {}) {
  const url = `${API_BASE_URL}${path}`;
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers || {}),
      },
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError({
      status: 0,
      code: 'backend_disconnected',
      message: `Cannot connect to backend at ${API_BASE_URL}. (${err.message})`,
      retryable: true,
    });
  }

  if (!response.ok) {
    const parsed = await parseErrorResponse(response);
    if (parsed.healthPayload) {
      return parsed.healthPayload;
    }
    throw parsed.error;
  }

  return response.json();
}

export const apiClient = {
  isMockMode: IS_MOCK_MODE,
  baseUrl: API_BASE_URL,

  async getHealth({ checkInference = false, signal } = {}) {
    if (IS_MOCK_MODE) return mockApi.getHealth({ checkInference });
    const qs = checkInference ? '?checkInference=true' : '?checkInference=false';
    return requestJson(`/api/health${qs}`, { method: 'GET', signal });
  },

  async uploadResumes(files, { onProgress, signal } = {}) {
    if (IS_MOCK_MODE) return mockApi.uploadResumes(files, { onProgress });

    const formData = new FormData();
    files.forEach((file) => formData.append('files', file, file.name));

    // Use XMLHttpRequest when progress callback is provided so upload bytes are real
    if (typeof onProgress === 'function' && typeof XMLHttpRequest !== 'undefined') {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API_BASE_URL}/api/resumes/upload`);
        xhr.setRequestHeader('Accept', 'application/json');

        if (signal) {
          signal.addEventListener('abort', () => xhr.abort(), { once: true });
        }

        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            onProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        };

        xhr.onload = () => {
          try {
            const payload = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 200 && xhr.status < 300) {
              onProgress(100);
              resolve(payload);
            } else {
              reject(
                new ApiError({
                  status: xhr.status,
                  code: payload.code || 'invalid_request',
                  message: payload.message || `Upload failed (HTTP ${xhr.status})`,
                  details: Array.isArray(payload.details) ? payload.details : [],
                })
              );
            }
          } catch {
            reject(
              new ApiError({
                status: xhr.status,
                code: 'internal_error',
                message: `Upload failed with HTTP ${xhr.status}`,
              })
            );
          }
        };

        xhr.onerror = () => {
          reject(
            new ApiError({
              status: 0,
              code: 'backend_disconnected',
              message: `Network error uploading resumes to ${API_BASE_URL}`,
              retryable: true,
            })
          );
        };

        xhr.onabort = () => {
          const abortErr = new Error('Upload cancelled');
          abortErr.name = 'AbortError';
          reject(abortErr);
        };

        xhr.send(formData);
      });
    }

    return requestJson('/api/resumes/upload', {
      method: 'POST',
      body: formData,
      signal,
    });
  },

  async createJob(payload, { signal } = {}) {
    if (IS_MOCK_MODE) return mockApi.createJob(payload);
    return requestJson('/api/jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    });
  },

  async createEvaluation(payload, { signal } = {}) {
    if (IS_MOCK_MODE) return mockApi.createEvaluation(payload);
    return requestJson('/api/evaluations', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    });
  },

  async getRankings(evaluationId, { version, signal } = {}) {
    if (IS_MOCK_MODE) return mockApi.getRankings(evaluationId, { version });
    const params = new URLSearchParams({ agentView: 'expanded' });
    if (version) params.set('version', String(version));
    const qs = `?${params}`;
    return requestJson(`/api/evaluations/${encodeURIComponent(evaluationId)}/rankings${qs}`, {
      method: 'GET',
      signal,
    });
  },

  async getCandidate(candidateId, { signal } = {}) {
    if (IS_MOCK_MODE) return mockApi.getCandidate(candidateId);
    return requestJson(`/api/candidates/${encodeURIComponent(candidateId)}`, {
      method: 'GET',
      signal,
    });
  },

  async getCandidateReport(evaluationId, candidateId, { version, signal } = {}) {
    if (IS_MOCK_MODE) return mockApi.getCandidateReport(evaluationId, candidateId, { version });
    const qs = version ? `?version=${encodeURIComponent(version)}` : '';
    return requestJson(
      `/api/evaluations/${encodeURIComponent(evaluationId)}/reports/${encodeURIComponent(candidateId)}${qs}`,
      { method: 'GET', signal }
    );
  },

  async rerankEvaluation(evaluationId, payload, { signal } = {}) {
    if (IS_MOCK_MODE) return mockApi.rerankEvaluation(evaluationId, payload);
    return requestJson(`/api/evaluations/${encodeURIComponent(evaluationId)}/rerank`, {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    });
  },

  async getMetrics(evaluationId, { version, signal } = {}) {
    if (IS_MOCK_MODE) return mockApi.getMetrics(evaluationId, { version });
    const params = new URLSearchParams({ agentView: 'expanded' });
    if (version) params.set('version', String(version));
    const qs = `?${params}`;
    return requestJson(`/api/evaluations/${encodeURIComponent(evaluationId)}/metrics${qs}`, {
      method: 'GET',
      signal,
    });
  },

  getExportUrl(evaluationId, { version, candidateId } = {}) {
    const params = new URLSearchParams();
    if (version) params.set('version', String(version));
    if (candidateId) params.set('candidateId', candidateId);
    const qs = params.toString();
    return `${API_BASE_URL}/api/evaluations/${encodeURIComponent(evaluationId)}/export${qs ? `?${qs}` : ''}`;
  },

  async downloadExportPdf(evaluationId, { version, candidateId, signal } = {}) {
    if (IS_MOCK_MODE) return mockApi.downloadExportPdf(evaluationId, { version, candidateId });
    const url = this.getExportUrl(evaluationId, { version, candidateId });
    const response = await fetch(url, { method: 'GET', signal });
    if (!response.ok) {
      const parsed = await parseErrorResponse(response);
      throw parsed.error || new ApiError({ status: response.status, message: 'PDF export failed' });
    }
    const blob = await response.blob();
    const disposition = response.headers.get('content-disposition') || '';
    const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
    const filename = match
      ? decodeURIComponent(match[1])
      : candidateId
      ? `hiregraph-${evaluationId}-${candidateId}.pdf`
      : `hiregraph-${evaluationId}-rankings.pdf`;
    return { blob, filename };
  },
};
