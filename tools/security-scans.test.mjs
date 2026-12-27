// Proves the security scans are wired: each one is enabled with a pinned version and fails on findings,
// CI runs the same command, and a laptop without the tool skips with a message while CI fails.
// The scans themselves need the network; evidence/security-scans.md in the kit repo shows them blocking real findings.
// Run: node --test tools/
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const checks = JSON.parse(readFileSync(join(root, "_config", "checks.json"), "utf8")).checks;
const ci = readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8");
const scan = (name) => checks.find((c) => c.name === name);

const SCANS = {
  "npm-audit": { needs: "npm", has: ["tools/npm-audit.mjs"] },
  "pip-audit-requirements": { needs: "pipx", has: [/pip-audit==\d+\.\d+\.\d+ /, "-r backend/requirements.txt"] },
  "pip-audit-pyproject": { needs: "pipx", has: [/pip-audit==\d+\.\d+\.\d+ \.$/] },
  semgrep: { needs: "pipx", has: [/semgrep==\d+\.\d+\.\d+ /, "--config p/owasp-top-ten", "--error", "--metrics=off", "--exclude=tools/*.mjs"] },
};

test("every scan is enabled, pinned, fails on findings, and CI runs the same command", () => {
  for (const [name, want] of Object.entries(SCANS)) {
    const c = scan(name);
    assert.ok(c, `${name} is in checks.json`);
    assert.notEqual(c.enabled, false, `${name} is enabled`);
    assert.equal(c.needs, want.needs, `${name} names the tool it needs`);
    assert.ok(Array.isArray(c.when) && c.when.length, `${name} only runs when its files exist`);
    for (const h of want.has) assert.ok(typeof h === "string" ? c.cmd.includes(h) : h.test(c.cmd), `${name} cmd has ${h}`);
    assert.ok(ci.includes(`run: ${c.cmd}`), `ci.yml runs exactly: ${c.cmd}`);
  }
});

// Windows expands a separate "tools/*.mjs" argument into file names, and semgrep then scanned only those.
test("no scan passes a wildcard as its own argument", () => {
  for (const c of checks.filter((c) => c.cmd.startsWith("pipx "))) assert.doesNotMatch(c.cmd, / ["']?[^\s=]*\*/, c.name);
});

test("CI scans the full git history for secrets with gitleaks pinned to a commit", () => {
  assert.match(ci, /fetch-depth: 0/);
  assert.match(ci, /uses: gitleaks\/gitleaks-action@[0-9a-f]{40} # v\d+\.\d+\.\d+/);
  assert.match(ci, /permissions:\n {2}contents: read/);
});

function sandbox(needs) {
  const dir = mkdtempSync(join(tmpdir(), "scans-"));
  mkdirSync(join(dir, "tools"));
  mkdirSync(join(dir, "_config"));
  for (const f of ["lessons.mjs", "run-checks.mjs"]) cpSync(join(here, f), join(dir, "tools", f));
  writeFileSync(join(dir, "_config", "checks.json"), JSON.stringify({ checks: [{ name: "scan", cmd: `${needs} --version`, needs }] }));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}

const run = (dir, ci) =>
  spawnSync(process.execPath, ["tools/run-checks.mjs"], { cwd: dir, env: { ...process.env, CI: ci, LESSONS_OFF: "1" }, encoding: "utf8" });

test("a missing tool is skipped with a message on a laptop and fails in CI", () => {
  const dir = sandbox("no-such-scanner-xyz");
  const local = run(dir, "");
  assert.equal(local.status, 0, local.stdout);
  assert.match(local.stdout, /scan: skipped: no-such-scanner-xyz not installed, CI still runs it/);
  const inCi = run(dir, "true");
  assert.equal(inCi.status, 1, inCi.stdout);
  assert.match(inCi.stdout, /run-checks: 1 failed: scan/);
});

test("an installed tool runs normally", () => {
  const r = run(sandbox("node"), "");
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /scan: node --version\n {2}pass/);
});

test("the workflow passes the kit's own Semgrep scan: pinned actions, no expressions inside shell commands", () => {
  for (const [, ref] of ci.matchAll(/uses: \S+@(\S+)/g)) assert.match(ref, /^[0-9a-f]{40}$/);
  for (const step of ci.split(/\n {6}- /)) assert.doesNotMatch(step.split("run:")[1] ?? "", /\$\{\{ *github\./);
});

test("a check that prints a lot still passes", () => {
  const dir = sandbox("node");
  writeFileSync(join(dir, "loud.mjs"), 'process.stdout.write("x".repeat(3e6));');
  writeFileSync(join(dir, "_config", "checks.json"), JSON.stringify({ checks: [{ name: "loud", cmd: "node loud.mjs" }] }));
  const r = run(dir, "");
  assert.equal(r.status, 0, r.stdout.slice(-300));
});
