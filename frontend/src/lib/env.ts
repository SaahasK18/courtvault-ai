/**
 * Typed accessors for public, non-secret Vite environment variables.
 *
 * Anything read here is inlined into the client bundle. NEVER add secrets.
 */

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL

export const API_BASE_URL: string =
  typeof rawBaseUrl === 'string' && rawBaseUrl.length > 0
    ? rawBaseUrl.replace(/\/+$/, '')
    : 'http://localhost:8000'
