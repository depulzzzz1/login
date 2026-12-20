import { auth } from './firebase';

export interface ApiErrorPayload {
  error?: string;
  code?: string;
  details?: Record<string, string[] | undefined>;
}

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  isJson: boolean;
  data: T & ApiErrorPayload;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    idToken?: string;
  } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'KiriyaAuth',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const token = options.idToken ?? (auth.currentUser ? await auth.currentUser.getIdToken() : undefined);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.toLowerCase().includes('application/json');
  const data = isJson
    ? ((await response.json().catch(() => ({}))) as T & ApiErrorPayload)
    : ({} as T & ApiErrorPayload);

  return { ok: response.ok && isJson, status: response.status, isJson, data };
}

/**
 * Only treats real JSON validation (422) or rate-limit (429) responses from our
 * Express API as blocking errors. When running on a static/shared preview where
 * /api/* returns 404, 405, HTML redirects, or network errors, returns null so
 * Firebase Auth + Cloud Firestore continue seamlessly.
 */
export function extractBlockingApiError<T>(
  result: ApiResult<T>,
): { error: string; code?: string } | null {
  if (result.ok || !result.isJson) return null;
  if (
    (result.status === 422 || result.status === 429) &&
    typeof result.data.error === 'string' &&
    result.data.error.trim().length > 0
  ) {
    return { error: result.data.error, code: result.data.code };
  }
  return null;
}

export async function syncOptionalApi(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    idToken?: string;
  } = {},
): Promise<void> {
  try {
    await apiRequest(path, options);
  } catch {
    // Best-effort session cookie sync; ignored when /api/* is unavailable on static hosting.
  }
}
