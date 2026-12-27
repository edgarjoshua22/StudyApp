// Proves the self-learning loop: the first miss becomes a lesson, similar kinds merge, a fix closes it,
// a miss after the fix reopens it, and guarded lessons close after quiet days.
// Run: node --test tools/
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), "lessons-"));
  mkdirSync(join(dir, "tools"));
  for (const f of ["lessons.mjs", "check-rules.mjs", "run-checks.mjs"]) cpSync(join(here, f), join(dir, "tools", f));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}

const env = { ...process.env, CI: "", LESSONS_OFF: "" };
const node = (dir, ...args) => spawnSync(process.execPath, args, { cwd: dir, env, encoding: "utf8" });
const lessonsMd = (dir) => readFileSync(join(dir, "_meta", "LESSONS.md"), "utf8");
const proposed = (dir) => readFileSync(join(dir, "_meta", "lessons", "proposed-checks.md"), "utf8");

test("the first time a rule is broken it becomes a lesson that every later session reads", () => {
  const dir = sandbox();
  mkdirSync(join(dir, "tests"));
  writeFileSync(join(dir, "tests", "a.test.js"), `it.${"skip"}("works", () => {});\n`);
  assert.equal(node(dir, "tools/check-rules.mjs", "tests/a.test.js").status, 1);
  node(dir, "tools/lessons.mjs", "mine");
  assert.match(lessonsMd(dir), /\| guarded \| `check-rules:no-skipped-tests` \| 1 \|/);
  assert.match(node(dir, "tools/lessons.mjs", "status").stdout, /1 open/);
});

test("a check that fails once before commit or push becomes a lesson", () => {
  const dir = sandbox();
  mkdirSync(join(dir, "_config"));
  writeFileSync(join(dir, "_config", "checks.json"), JSON.stringify({ checks: [{ name: "unit-tests", cmd: "node -e \"process.exit(3)\"" }] }));
  assert.equal(node(dir, "tools/run-checks.mjs").status, 1);
  node(dir, "tools/lessons.mjs", "mine");
  assert.match(lessonsMd(dir), /`checks:unit-tests` \| 1 \|/);
});

test("one owner correction opens a lesson with a proposed check; resolve closes it; a new miss reopens it", () => {
  const dir = sandbox();
  node(dir, "tools/lessons.mjs", "log", "owner", "UI overflow", "card text crosses border at 375px");
  node(dir, "tools/lessons.mjs", "log", "owner", "ui-overflow", "arrow misaligned at 375px");
  node(dir, "tools/lessons.mjs", "mine");
  assert.match(lessonsMd(dir), /\| open \| `owner:ui-overflow` \| 2 \|/, "similar kinds merge into one lesson");
  assert.match(proposed(dir), /card text crosses border/);

  node(dir, "tools/lessons.mjs", "resolve", "owner:ui-overflow", "overflow test in tests/ui-overflow.spec.ts");
  assert.doesNotMatch(lessonsMd(dir), /ui-overflow/, "closed lessons leave the file so it stays short");
  assert.match(lessonsMd(dir), /1 closed lesson/);
  assert.match(proposed(dir), /Nothing open/);

  node(dir, "tools/lessons.mjs", "log", "owner", "ui-overflow", "came back on the settings page");
  node(dir, "tools/lessons.mjs", "mine");
  assert.match(lessonsMd(dir), /\| reopened \| `owner:ui-overflow`/);
});

test("a guarded lesson closes after 14 quiet days", () => {
  const dir = sandbox();
  mkdirSync(join(dir, "_meta", "lessons"), { recursive: true });
  const old = new Date(Date.now() - 20 * 864e5).toISOString();
  writeFileSync(join(dir, "_meta", "lessons", "events.jsonl"), `${JSON.stringify({ at: old, run: "r1", source: "check-rules", kind: "no-secrets", detail: "x", type: "miss" })}\n`);
  node(dir, "tools/lessons.mjs", "mine");
  assert.match(lessonsMd(dir), /No misses yet/);
});

test("nothing is logged on CI runners", () => {
  const dir = sandbox();
  spawnSync(process.execPath, ["tools/lessons.mjs", "log", "owner", "x", "y"], { cwd: dir, env: { ...process.env, CI: "true" }, encoding: "utf8" });
  node(dir, "tools/lessons.mjs", "mine");
  assert.match(lessonsMd(dir), /No misses yet/);
});

test("a failed check logs the line that names the problem, without colour codes", () => {
  const dir = sandbox();
  mkdirSync(join(dir, "_config"));
  const out = {
    tests: "✔ fine (1ms)\n✖ adds (1ms)\n  code: 'ERR_ASSERTION'\n  }",
    lint: "\u001b[0msrc/a.js\u001b[0m format ━━━\n\u001b[31m× differs\u001b[0m\n\u001b[0m",
  };
  writeFileSync(join(dir, "print.mjs"), `console.log(${JSON.stringify(out)}[process.argv[2]]); process.exit(1);\n`);
  const checks = Object.keys(out).map((name) => ({ name, cmd: `node print.mjs ${name}` }));
  writeFileSync(join(dir, "_config", "checks.json"), JSON.stringify({ checks }));
  assert.equal(node(dir, "tools/run-checks.mjs").status, 1);
  const events = readFileSync(join(dir, "_meta", "lessons", "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(events.map((e) => e.detail), ["✖ adds (1ms)", "src/a.js format ━━━"]);
});

test("a check runs on new files that are not added to git yet, but not on ignored ones", () => {
  const dir = sandbox();
  mkdirSync(join(dir, "_config"));
  writeFileSync(join(dir, "_config", "checks.json"), JSON.stringify({ checks: [{ name: "lint", cmd: "node -e \"process.exit(3)\"", when: [".js"] }] }));
  writeFileSync(join(dir, ".gitignore"), "dist/\n");
  mkdirSync(join(dir, "dist"));
  writeFileSync(join(dir, "dist", "built.js"), "");
  assert.equal(node(dir, "tools/run-checks.mjs").status, 0);
  writeFileSync(join(dir, "new.js"), "");
  assert.equal(node(dir, "tools/run-checks.mjs").status, 1);
});
