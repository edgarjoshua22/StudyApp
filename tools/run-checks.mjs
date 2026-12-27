#!/usr/bin/env node
// Runs the project's checks listed in _config/checks.json (lint, tests, rule check).
// A check with "needs" is skipped with a message when that tool is missing locally; CI always runs it.
// Every failure is logged to the lessons log, so a check that keeps failing before a commit or push
// becomes a lesson that every agent reads. Used by prove-it-works, the pre-push hook and CI.
//
//   node tools/run-checks.mjs            run every enabled check
//   node tools/run-checks.mjs --only NAME
import { readFileSync, existsSync } from "node:fs";
import { spawnSync, execFileSync } from "node:child_process";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { logEvents, repoRoot } from "./lessons.mjs";

const root = repoRoot();
const cfgPath = join(root, "_config", "checks.json");
if (!existsSync(cfgPath)) {
  console.error("run-checks: _config/checks.json is missing");
  process.exit(1);
}
const { checks = [] } = JSON.parse(readFileSync(cfgPath, "utf8"));
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;

let files = [];
try {
  files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
} catch {
  files = [];
}

const failed = [];
const skipped = [];
for (const c of checks) {
  if (c.enabled === false || (only && c.name !== only)) continue;
  if (Array.isArray(c.when) && c.when.length && !files.some((f) => c.when.some((ext) => f.endsWith(ext)))) {
    console.log(`- ${c.name}: skipped (no ${c.when.join(" ")} files)`);
    continue;
  }
  // A laptop without the tool should still be able to push; CI sets CI=true, so there a missing tool fails.
  if (c.needs && !process.env.CI && spawnSync(c.needs, ["--version"], { shell: true, stdio: "ignore" }).status !== 0) {
    console.log(`- ${c.name}: skipped: ${c.needs} not installed, CI still runs it`);
    skipped.push(c.name);
    continue;
  }
  process.stdout.write(`- ${c.name}: ${c.cmd}\n`);
  // Node stops a command that prints more than 1 MB by default, which looked like a failed check.
  const r = spawnSync(c.cmd, { cwd: root, shell: true, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", maxBuffer: 1e8 });
  const out = stripVTControlCharacters(`${r.stdout || ""}${r.stderr || ""}`).trim();
  if (r.status === 0) {
    console.log("  pass");
  } else {
    console.log(`  FAIL (exit ${r.status})\n${out.split("\n").slice(-15).join("\n")}`);
    // Test runners name the failing test on a marked line; linters name the file on their first line.
    const lines = out.split("\n").filter((l) => l.trim());
    const detail = (lines.find((l) => /^\s*(✖|not ok|FAIL)/.test(l)) || lines[0] || `exit ${r.status}`).trim();
    failed.push({ name: c.name, detail, logsItself: c.logs_itself === true });
  }
}

const toLog = failed.filter((f) => !f.logsItself).map((f) => ({ source: "checks", kind: f.name, detail: f.detail }));
logEvents(toLog);
console.log(failed.length ? `\nrun-checks: ${failed.length} failed: ${failed.map((f) => f.name).join(", ")}` : `\nrun-checks: all passed${skipped.length ? `, but NOT checked here: ${skipped.join(", ")}` : ""}`);
process.exit(failed.length ? 1 : 0);
