import assert from 'node:assert/strict';
import test from 'node:test';
import { signUpProblem } from '../lib/account.js';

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
