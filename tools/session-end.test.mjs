// Proves the session-end record: it writes the resume block and a log line, replaces its own block
// instead of piling up, skips when nothing moved, lists file names only, and never fails the exit.
// Run: node --test "tools/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

function project() {
  const dir = mkdtempSync(join(tmpdir(), "session-end-"));
  mkdirSync(join(dir, "tools"));
  mkdirSync(join(dir, "_meta"));
  cpSync(join(here, "session-end.mjs"), join(dir, "tools", "session-end.mjs"));
  writeFileSync(join(dir, "_meta", "HANDOFF.md"), "# Handoff\n\n## Resume point\n\n- Next step: x\n");
  writeFileSync(join(dir, "_meta", "LOG.md"), "# Session log\n");
  execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}
const run = (dir, ...a) => spawnSync(process.execPath, ["tools/session-end.mjs", ...a], { cwd: dir, encoding: "utf8", env: { ...process.env, HOME: dir, USERPROFILE: dir } });
const read = (dir, f) => readFileSync(join(dir, "_meta", f), "utf8");

test("records the branch, last commit and uncommitted file names when a session ends", () => {
  const dir = project();
  writeFileSync(join(dir, "app.js"), "const apiKey = 'not copied';\n");
  execFileSync("git", ["add", "-A"], { cwd: dir });
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "first"], { cwd: dir });
  writeFileSync(join(dir, "app.js"), "const apiKey = 'not copied';\nchanged\n");
  writeFileSync(join(dir, "_meta", "LOG.md"), "# Session log\nedited\n");
  assert.equal(run(dir).status, 0);
  const h = read(dir, "HANDOFF.md");
  assert.match(h, /## Resume point/, "the hand-written resume point stays");
  assert.match(h, /Auto resume point \(written when the session ended/);
  assert.match(h, /  - app\.js\n/, "the file name is complete, even when git status starts the line with a space");
  assert.doesNotMatch(h, /_meta/, "the kit's own notes are not listed");
  assert.doesNotMatch(h, /not copied/, "file contents never go in");
  assert.match(read(dir, "LOG.md"), /auto \(session end\) \| 1 file\(s\) not committed, last commit [0-9a-f]+/);
});

test("skips when nothing moved and replaces its own block when something did", () => {
  const dir = project();
  run(dir);
  run(dir);
  assert.equal(read(dir, "LOG.md").split("\n").filter((l) => l.includes("auto (")).length, 1);
  writeFileSync(join(dir, "b.js"), "x\n");
  run(dir, "--start");
  const h = read(dir, "HANDOFF.md");
  assert.equal(h.match(/auto-resume:start/g).length, 1);
  assert.match(h, /seen at session start/);
  assert.match(h, /- b\.js/);
});

test("never fails, even outside a project", () => {
  const dir = mkdtempSync(join(tmpdir(), "session-end-empty-"));
  mkdirSync(join(dir, "tools"));
  cpSync(join(here, "session-end.mjs"), join(dir, "tools", "session-end.mjs"));
  assert.equal(run(dir).status, 0);
});
