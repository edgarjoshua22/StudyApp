import assert from 'node:assert/strict';
import { test } from 'node:test';
import { audit } from './npm-audit.mjs';

const adv = (name, id, severity) => ({
  name,
  severity,
  title: 't',
  url: `https://github.com/advisories/${id}`,
});
const report = (...via) => ({ vulnerabilities: { x: { via } } });
const exceptions = { tar: { advisories: ['GHSA-old'] } };
const ids = (list) => list.map(([id]) => id);

test('only the listed advisory of the listed package passes', () => {
  const r = audit(
    report(
      adv('tar', 'GHSA-old', 'high'),
      adv('tar', 'GHSA-new', 'high'),
      adv('ws', 'GHSA-ws', 'critical'),
      adv('glob', 'GHSA-mod', 'moderate'),
      'tar',
    ),
    exceptions,
  );
  assert.deepEqual(ids(r.allowed), ['GHSA-old']);
  assert.deepEqual(ids(r.blocking), ['GHSA-new', 'GHSA-ws']);
});

test('a fixed advisory is reported as stale', () => {
  assert.deepEqual(audit(report(), exceptions).stale, ['GHSA-old']);
});

test('no answer from npm is a failure, not a pass', () => {
  assert.throws(() => audit({ message: 'offline' }, exceptions), /offline/);
  assert.throws(() => audit({}, exceptions), /no result/);
});
