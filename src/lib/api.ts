import { auth } from './firebase';

export interface ApiErrorPayload {
  error?: string;
  code?: string;
  details?: Record<string, string[] | undefined>;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    idToken?: string;
  } = {},
): Promise<{ ok: boolean; status: number; data: T & ApiErrorPayload }> {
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

  const data = (await response.json().catch(() => ({}))) as T & ApiErrorPayload;
  return { ok: response.ok, status: response.status, data };
}
