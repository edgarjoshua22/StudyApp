import { requestHeaders } from './requestHeaders';
import { supabase } from './supabase';

export const API_BASE = process.env.EXPO_PUBLIC_API_URL;

export async function apiFetch(path, options = {}) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const { timeout = 30000, ...opts } = options;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...opts,
      signal: controller.signal,
      headers: requestHeaders(session?.access_token, opts),
    });
    return res;
  } finally {
    clearTimeout(timeoutId);
  }
}
