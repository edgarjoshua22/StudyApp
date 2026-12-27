import assert from 'node:assert/strict';
import test from 'node:test';
import { requestHeaders } from '../lib/requestHeaders.js';

test('a text body is labelled JSON, so the server accepts it', () => {
  assert.deepEqual(requestHeaders('t', { body: '{}' }), {
    Authorization: 'Bearer t',
    'Content-Type': 'application/json',
  });
  assert.deepEqual(requestHeaders(null, { method: 'POST' }), {});
  assert.equal(
    requestHeaders('t', { body: 'a', headers: { 'Content-Type': 'text/csv' } })['Content-Type'],
    'text/csv',
  );
});
