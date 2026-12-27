// Proves model routing: kinds start on their configured tier, a failure escalates one tier and is
// remembered so the next ticket of that kind starts higher, and the strong tier failing stops.
// Run: node --test "tools/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
function project() {
  const dir = mkdtempSync(join(tmpdir(), "route-"));
  mkdirSync(join(dir, "tools"));
  mkdirSync(join(dir, "_config"));
  for (const f of ["route.mjs", "lessons.mjs"]) cpSync(join(here, f), join(dir, "tools", f));
  cpSync(join(here, "..", "_config", "routing.json"), join(dir, "_config", "routing.json"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}
const route = (dir, ...a) => spawnSync(process.execPath, ["tools/route.mjs", ...a], { cwd: dir, encoding: "utf8", env: { ...process.env, CI: "", LESSONS_OFF: "" } });

test("each kind starts on its tier and unknown kinds start on standard", () => {
  const dir = project();
  assert.equal(route(dir, "pick", "search").stdout.trim(), "fast haiku");
  assert.equal(route(dir, "pick", "feature").stdout.trim(), "standard sonnet");
  assert.equal(route(dir, "pick", "security").stdout.trim(), "strong opus");
  assert.equal(route(dir, "pick", "something-new").stdout.trim(), "standard sonnet");
});

test("one failure moves that kind up a tier for every later ticket, and becomes a lesson", () => {
  const dir = project();
  assert.equal(route(dir, "escalate", "rename", "fast", "tests failed after rename").stdout.trim(), "standard sonnet");
  assert.equal(route(dir, "pick", "rename").stdout.trim(), "standard sonnet");
  assert.equal(route(dir, "pick", "docs").stdout.trim(), "fast haiku", "other kinds are unaffected");
  spawnSync(process.execPath, ["tools/lessons.mjs", "mine"], { cwd: dir, env: { ...process.env, CI: "", LESSONS_OFF: "" } });
  assert.match(readFileSync(join(dir, "_meta", "LESSONS.md"), "utf8"), /routing:rename/);
});

test("a failure on the strong tier stops instead of looping", () => {
  const dir = project();
  const r = route(dir, "escalate", "security", "strong", "still failing");
  assert.equal(r.status, 2);
  assert.match(r.stdout, /Split the ticket smaller or ask the owner/);
});
