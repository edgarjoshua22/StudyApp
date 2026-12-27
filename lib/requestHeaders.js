// React Native labels an unlabelled text body text/plain, which the server refuses.
export function requestHeaders(token, { body, headers } = {}) {
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}),
    ...headers,
  };
}
