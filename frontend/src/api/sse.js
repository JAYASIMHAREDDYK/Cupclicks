import { API_BASE_URL, IS_MOCK_MODE } from './client';
import { ApiError } from './errors';
import { mockApi } from './mockAdapter';

/**
 * Connects to GET /api/evaluations/{id}/stream?version={v} using fetch + ReadableStream
 * so we can send Last-Event-ID headers on reconnect, parse `event: workflow` frames,
 * and abort cleanly via AbortController.
 */
export function subscribeEvaluationStream({
  evaluationId,
  version,
  lastSequence = 0,
  onEvent,
  onStatusChange,
  onError,
  onComplete,
}) {
  if (IS_MOCK_MODE) {
    return mockApi.subscribeEvaluationStream({
      evaluationId,
      version,
      onEvent,
      onStatusChange,
      onError,
      onComplete,
    });
  }

  let stopped = false;
  let currentController = null;
  let currentSeq = lastSequence;
  let retryAttempt = 0;
  let retryTimer = null;

  const stop = () => {
    stopped = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (currentController) currentController.abort();
    onStatusChange?.('disconnected');
  };

  const connect = async () => {
    if (stopped) return;
    currentController = new AbortController();
    onStatusChange?.(retryAttempt > 0 ? 'reconnecting' : 'connecting');

    const params = new URLSearchParams({ agentView: 'expanded' });
    if (version) params.set('version', String(version));
    const qs = params.toString();
    const url = `${API_BASE_URL}/api/evaluations/${encodeURIComponent(evaluationId)}/stream${qs ? `?${qs}` : ''}`;

    const headers = { Accept: 'text/event-stream' };
    if (currentSeq > 0) {
      headers['Last-Event-ID'] = String(currentSeq);
    }

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: currentController.signal,
      });

      if (!response.ok) {
        let msg = `Stream failed with HTTP ${response.status}`;
        try {
          const errBody = await response.json();
          msg = errBody.message || msg;
        } catch {
          // ignore
        }
        const fatal = response.status === 404 || response.status === 422;
        onError?.(new ApiError({ status: response.status, message: msg, retryable: !fatal }));
        if (fatal) {
          stop();
          return;
        }
        throw new Error(msg);
      }

      retryAttempt = 0;
      onStatusChange?.('connected');

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('ReadableStream not supported by browser');
      }

      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let terminalReached = false;

      while (!stopped) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // Process complete SSE frames separated by double newline (\n\n or \r\n\r\n)
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() || '';

        for (const frame of frames) {
          if (!frame.trim() || frame.startsWith(':')) continue; // heartbeat comment
          let eventName = 'message';
          let eventId = null;
          const dataLines = [];

          for (const line of frame.split(/\r?\n/)) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('id:')) {
              eventId = line.slice(3).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trimStart());
            }
          }

          if (dataLines.length === 0) continue;
          const rawData = dataLines.join('\n');
          let parsed;
          try {
            parsed = JSON.parse(rawData);
          } catch {
            continue;
          }

          if (eventId !== null && !Number.isNaN(Number(eventId))) {
            currentSeq = Math.max(currentSeq, Number(eventId));
          } else if (parsed.sequence) {
            currentSeq = Math.max(currentSeq, Number(parsed.sequence));
          }

          if (eventName === 'workflow' || parsed.type) {
            onEvent?.(parsed);
            if (parsed.type === 'evaluation_completed' || parsed.type === 'evaluation_failed') {
              terminalReached = true;
              onComplete?.(parsed);
            }
          }
        }
      }

      if (terminalReached) {
        stopped = true;
        onStatusChange?.('completed');
        return;
      }

      // Stream closed unexpectedly before terminal event -> schedule reconnect
      if (!stopped) {
        scheduleReconnect();
      }
    } catch (err) {
      if (stopped || err.name === 'AbortError') return;
      onError?.(err);
      scheduleReconnect();
    }
  };

  const scheduleReconnect = () => {
    if (stopped) return;
    retryAttempt += 1;
    if (retryAttempt > 6) {
      onStatusChange?.('failed');
      onError?.(new Error('SSE stream disconnected after maximum reconnect attempts.'));
      return;
    }
    const delayMs = Math.min(1000 * 2 ** (retryAttempt - 1), 10000);
    onStatusChange?.('reconnecting');
    retryTimer = setTimeout(connect, delayMs);
  };

  connect();
  return stop;
}
