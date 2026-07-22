import axios, { AxiosError, type AxiosInstance } from 'axios'

import { API_BASE_URL } from '../lib/env'

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20_000,
  headers: {
    Accept: 'application/json',
  },
})

export interface ApiError {
  /** HTTP status, or null for network/timeout failures. */
  status: number | null
  /** Stable machine code from the backend envelope, when available. */
  code: string | null
  /** Human-readable, safe-to-display message. */
  message: string
}

interface BackendErrorEnvelope {
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
  // Legacy / FastAPI default shape fallback.
  detail?: string
  message?: string
}

/**
 * Normalize any thrown value into a small, safe {@link ApiError}.
 *
 * The backend returns `{ error: { code, message, details } }`; we prefer that
 * envelope, fall back to FastAPI's `detail`, then to the Axios message. We
 * never surface response internals or stack traces.
 */
export function toApiError(error: unknown): ApiError {
  if (axios.isAxiosError(error)) {
    const axErr = error as AxiosError<BackendErrorEnvelope>
    const status = axErr.response?.status ?? null
    const data = axErr.response?.data

    const envelope = data?.error
    const message =
      envelope?.message ??
      data?.detail ??
      data?.message ??
      networkMessage(axErr) ??
      'Request failed'

    return {
      status,
      code: envelope?.code ?? null,
      message,
    }
  }

  if (error instanceof Error) {
    return { status: null, code: null, message: error.message }
  }
  return { status: null, code: null, message: 'Unknown error' }
}

function networkMessage(error: AxiosError): string | undefined {
  if (error.code === 'ECONNABORTED') return 'The request timed out. Please try again.'
  if (error.response == null) {
    return 'Cannot reach the API. Confirm the backend is running and reachable.'
  }
  return error.message
}

/** True when the failure is a normalized {@link ApiError}. */
export function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'message' in value &&
    'status' in value &&
    'code' in value
  )
}
