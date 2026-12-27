import assert from 'node:assert/strict';
import test from 'node:test';
import { untilStalled } from '../lib/stall.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('a download that hangs is given up, a slow one that moves is not', async () => {
  await assert.rejects(
    untilStalled(() => new Promise(() => {}), 40),
    /stalled/,
  );
  const slow = async (moved) => {
    for (let i = 0; i < 5; i++) {
      await wait(30);
      moved();
    }
    return 'whole';
  };
  assert.equal(await untilStalled(slow, 90), 'whole');
});
