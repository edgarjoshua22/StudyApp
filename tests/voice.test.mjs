import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joinWav, pieces, sayable, toVoice, VOICES } from '../lib/speechText.js';
import { makeQueue } from '../lib/voiceQueue.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

test('the first piece is one short sentence, so sound starts early', () => {
  const p = pieces(
    'The Datu. He led the barangay. ' +
      'He settled disputes with the elders of the village. '.repeat(20),
  );
  assert.equal(p[0], 'The Datu. He led the barangay.');
  assert.ok(p.slice(1).every((x) => x.length <= 300));
  assert.equal(
    p.join(' ').length,
    (
      'The Datu. He led the barangay. ' +
      'He settled disputes with the elders of the village. '.repeat(20)
    ).trim().length,
  );
});
test('nothing to read gives no pieces', () => {
  assert.deepEqual(pieces(' ** '), []);
  assert.deepEqual(pieces(null), []);
});

test('Filipino words are respelled as one flowing word', () => {
  assert.equal(
    sayable('Barangays had a datu. The BARANGAY, two datus.'),
    'bahrangais had a dahtoo. The bahrangai, two dahtoos.',
  );
  assert.equal(sayable('update the data'), 'update the data');
  assert.equal(
    sayable('The caches and the cache of yachts, in width.'),
    'The cashes and the cash of yots, in widdth.',
  );
  assert.equal(sayable('Bandwidth and cached choirs'), 'Bandwidth and cached kwires');
});

test('every old saved voice becomes a natural one', () => {
  for (const old of ['phone:en-us-x', 'warm', 'calm', null, 'junk'])
    assert.ok(VOICES.some((v) => v.id === toVoice(old).id));
  assert.equal(toVoice(VOICES[1].id).id, VOICES[1].id);
});

test('saved audio keeps the sample rate of the voice', () => {
  const wav = (n) => {
    const b = new Uint8Array(44 + n);
    const d = new DataView(b.buffer);
    d.setUint32(24, 44100, true);
    b.set([100, 97, 116, 97], 36);
    b.fill(7, 44);
    return b;
  };
  const out = joinWav([wav(10), wav(6)]);
  const d = new DataView(out.buffer);
  assert.equal(d.getUint32(24, true), 44100);
  assert.equal(d.getUint32(28, true), 88200);
  assert.equal(d.getUint32(40, true), 16);
  assert.equal(out.length, 60);
  assert.equal(out[59], 7);
});

test('one job at a time, urgent first, same text made once', async () => {
  const log = [];
  const open = [];
  const q = makeQueue((k) => {
    log.push(k);
    return new Promise((r) => open.push(() => r(k)));
  });
  const a = q.add('a', 'play');
  q.add('b', 'play').catch(() => {});
  const c = q.add('c', 'play', true);
  assert.equal(q.add('a', 'play'), a);
  await tick();
  assert.deepEqual(log, ['a']);
  open[0]();
  assert.equal(await a, 'a');
  await tick();
  assert.deepEqual(log, ['a', 'c']);
  open[1]();
  await c;
});
test('a waiting preload jumps ahead when it is needed now', async () => {
  const log = [];
  const open = [];
  const q = makeQueue((k) => {
    log.push(k);
    return new Promise((r) => open.push(r));
  });
  for (const k of ['a', 'b', 'c']) q.add(k, 'play');
  q.add('c', 'play', true);
  await tick();
  open[0]();
  await tick();
  await tick();
  assert.deepEqual(log, ['a', 'c']);
});
test('stop drops waiting work but not a save that needs it; failures do not block', async () => {
  const log = [];
  const open = [];
  const q = makeQueue((k) => {
    log.push(k);
    return new Promise((r, x) => open.push([r, x]));
  });
  const a = q.add('a', 'play');
  const b = q.add('b', 'play');
  const c = q.add('c', 'play');
  q.add('c', 'save');
  q.drop('play');
  await assert.rejects(b, /stopped/);
  await tick();
  open[0][1](new Error('bad'));
  await assert.rejects(a, /bad/);
  await tick();
  assert.deepEqual(log, ['a', 'c']);
  open[1][0]('ok');
  assert.equal(await c, 'ok');
  q.add('a', 'play');
  await tick();
  assert.deepEqual(log, ['a', 'c', 'a']);
});

test('no long piece straight after a short start', () => {
  const s = 'Before 1521, most people in the islands lived in barangays. ';
  const len = pieces('The datu. ' + s.repeat(12)).map((p) => p.length);
  assert.ok(len[0] > 50 && len[0] <= 80, String(len));
  assert.ok(len[1] <= 140 && Math.max(...len) <= 220, String(len));
});

test('lists and very long sentences are split too, with no word lost', () => {
  const list =
    'Types of water\n- Surface water\n- Ground water\n' +
    'another point about water supply\n'.repeat(12);
  const long =
    'A treatment plant removes solids, kills germs, and adjusts the acidity of the water, ' +
    'then sends it through long pipes to every home '.repeat(8) +
    'in town.';
  for (const t of [list, long, 'x'.repeat(500)]) {
    const p = pieces(t);
    assert.ok(Math.max(...p.map((x) => x.length)) <= 221, String(p.map((x) => x.length)));
    const plain = (s) => s.replace(/[^a-z]/gi, '');
    assert.equal(plain(p.join('')), plain(t));
  }
  assert.match(pieces(list)[0], /^Types of water\. Surface water\. Ground water\./);
});

test('a short title is not followed by one huge piece', () => {
  const p = pieces(
    'The datu. Each barangay was led by a datu, who settled disputes with the elders, kept the peace between families, organised the planting and the harvest, looked after the boats, and spoke for the village when traders arrived.',
  );
  assert.ok(p[0].length > 40 && p[0].length <= 80, p[0]);
  assert.ok(p[1].length <= 140, p[1]);
});
