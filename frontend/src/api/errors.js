export class ApiError extends Error {
  constructor({ status = 0, code = 'internal_error', message = 'Request failed', details = [], retryable = false }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryable = retryable;
  }
}

export function mapDiagnosticMessage(health, networkError = null) {
  if (networkError || !health) {
    return {
      category: 'backend_disconnected',
      title: 'Backend Disconnected',
      description:
        networkError?.message ||
        'Unable to reach the FastAPI backend. Confirm the backend server is running and VITE_API_BASE_URL is configured correctly.',
      severity: 'destructive',
      actionableHint: 'Start Jay’s FastAPI backend and click Retry Health Check.',
    };
  }

  const failureCode = health.error?.code;

  if (!health.cliInstalled || failureCode === 'cli_unavailable') {
    return {
      category: 'codex_not_installed',
      title: 'Codex Not Installed',
      description:
        health.error?.message ||
        'The OpenAI Codex CLI binary was not detected on the backend host. HireGraph AI requires an installed Codex CLI for real inference.',
      severity: 'destructive',
      actionableHint: 'Install the official OpenAI Codex CLI on the backend host.',
    };
  }

  if (health.authenticated === false || failureCode === 'authentication_failed') {
    return {
      category: 'auth_required',
      title: 'Authentication Required',
      description:
        health.error?.message ||
        'Codex CLI is installed, but no active authenticated session was found on the backend host. Authentication stays strictly on the host—never enter credentials in this browser.',
      severity: 'warning',
      actionableHint: 'Sign in via Codex CLI directly in the backend host terminal (`codex login`), then re-check health.',
    };
  }

  if (failureCode === 'rate_limited') {
    return {
      category: 'usage_limit_reached',
      title: 'Usage Limit Reached',
      description:
        health.error?.message ||
        'OpenAI Codex subscription or rate limit reached. Wait for quota reset before launching new evaluations.',
      severity: 'warning',
      actionableHint: 'Wait for subscription window reset or inspect cached results.',
    };
  }

  if (failureCode === 'timeout') {
    return {
      category: 'request_timed_out',
      title: 'Request Timed Out',
      description:
        health.error?.message ||
        'The Codex inference health probe or subprocess timed out before completing.',
      severity: 'warning',
      actionableHint: 'Retry the live inference probe or check backend host responsiveness.',
    };
  }

  if (
    health.status === 'unavailable' ||
    health.inference === 'failed' ||
    failureCode === 'model_unavailable' ||
    failureCode === 'isolation_unverified' ||
    failureCode === 'inference_failed'
  ) {
    return {
      category: 'inference_unavailable',
      title: 'Inference Unavailable',
      description:
        health.error?.message ||
        'Codex runtime inference is currently unavailable or sandbox isolation could not be verified.',
      severity: 'destructive',
      actionableHint: 'Inspect backend diagnostics for sandbox/model errors.',
    };
  }

  if (health.status === 'degraded' || health.inference === 'not_checked') {
    return {
      category: 'not_checked',
      title: 'CLI Ready — Live Inference Not Yet Probed',
      description:
        'Codex CLI is installed and authenticated. Run a synthetic live probe (?checkInference=true) to verify end-to-end inference latency.',
      severity: 'info',
      actionableHint: 'Click "Run Live Probe" to verify real Codex execution.',
    };
  }

  return {
    category: 'ready',
    title: 'Codex Runtime Ready',
    description: `Authenticated Codex CLI${health.cliVersion ? ` (${health.cliVersion})` : ''} passed live inference verification.`,
    severity: 'success',
    actionableHint: null,
  };
}

export function formatRuntimeFailure(failure) {
  if (!failure) return null;
  const labels = {
    cli_unavailable: 'Codex Not Installed',
    authentication_failed: 'Authentication Required',
    model_unavailable: 'Inference Unavailable (Model)',
    rate_limited: 'Usage Limit Reached',
    timeout: 'Request Timed Out',
    isolation_unverified: 'Sandbox Isolation Unverified',
    inference_failed: 'Inference Unavailable',
    document_parse_failed: 'Document Parse Failed',
    empty_document: 'Empty Document',
    ocr_unavailable: 'OCR Unavailable',
    unsupported_claim: 'Unsupported Claim',
    contradictory_dates: 'Contradictory Dates',
    invalid_duration: 'Invalid Duration',
    invalid_job_requirements: 'Invalid Job Requirements',
    invalid_json: 'Invalid Structured Output',
    schema_violation: 'Schema Violation',
    embedding_unavailable: 'Embedding Model Unavailable',
    interrupted: 'Evaluation Cancelled',
    internal_error: 'Internal Server Error',
  };
  return {
    title: labels[failure.code] || failure.code,
    message: failure.message,
    retryable: Boolean(failure.retryable),
    code: failure.code,
  };
}
