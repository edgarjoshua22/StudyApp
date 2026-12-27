#!/usr/bin/env node
// Runs npm audit and fails on every high or critical advisory that _config/audit-exceptions.json does not list.
// Exceptions name single advisories, so a new problem in the same package still fails.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './lessons.mjs';

export function audit(report, exceptions) {
  // No list means npm could not check (offline, broken lockfile), which is not the same as "no problems".
  if (!report?.vulnerabilities) throw new Error(report?.message || 'npm audit gave no result');
  const found = new Map();
  for (const { via } of Object.values(report.vulnerabilities)) {
    for (const v of via) {
      if (['high', 'critical'].includes(v.severity)) found.set(v.url.split('/').pop(), v);
    }
  }
  const allowed = (id, v) => exceptions[v.name]?.advisories.includes(id);
  const listed = Object.values(exceptions).flatMap((e) => e.advisories);
  return {
    blocking: [...found].filter(([id, v]) => !allowed(id, v)),
    allowed: [...found].filter(([id, v]) => allowed(id, v)),
    stale: listed.filter((id) => !found.has(id)),
  };
}

if (process.argv[1]?.endsWith('npm-audit.mjs')) {
  const root = repoRoot();
  try {
    const { exceptions } = JSON.parse(
      readFileSync(join(root, '_config', 'audit-exceptions.json'), 'utf8'),
    );
    const r = spawnSync('npm audit --json', {
      cwd: root,
      shell: true,
      encoding: 'utf8',
      maxBuffer: 1e8,
    });
    const { blocking, allowed, stale } = audit(JSON.parse(r.stdout), exceptions);
    for (const [id, v] of blocking) console.log(`FAIL ${v.severity} ${v.name} ${id}: ${v.title}`);
    if (stale.length)
      console.log(`No longer reported, remove from the exceptions: ${stale.join(', ')}`);
    console.log(
      `npm-audit: ${blocking.length} blocking, ${allowed.length} allowed as known exceptions`,
    );
    process.exitCode = blocking.length ? 1 : 0;
  } catch (e) {
    console.log(`FAIL npm-audit could not check: ${e.message}`);
    process.exitCode = 1;
  }
}
