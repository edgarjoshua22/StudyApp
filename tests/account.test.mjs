import assert from 'node:assert/strict';
import test from 'node:test';
import { setupDone, signUpProblem } from '../lib/account.js';

test('an account needs a real email and a password', () => {
  for (const [email, pw] of [
    ['', ''],
    [null, null],
    ['ana', 'longenough'],
    ['ana@mail.com', ''],
    ['ana@mail.com', 'short'],
    ['  ', 'longenough'],
  ]) {
    assert.ok(signUpProblem(email, pw), `${email} / ${pw}`);
  }
  assert.equal(signUpProblem(' ana@mail.com ', 'longenough'), null);
});

test('no internet at start does not repeat the first-time setup', () => {
  const failed = { data: null, error: { message: 'Network request failed' } };
  assert.equal(setupDone(failed, null), true);
  assert.equal(setupDone(failed, false), false);
  assert.equal(setupDone({ data: { onboarding_completed: true }, error: null }, null), true);
  assert.equal(setupDone({ data: null, error: null }, null), false);
});
