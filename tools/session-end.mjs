#!/usr/bin/env node
// Records where the work stood when a session ended, so nothing is lost if nobody wrote a handoff.
// It only records state (branch, last commit, files not yet committed); it never starts a handoff,
// never blocks the exit and never writes file contents, so no secrets can leak into it.
//
//   node tools/session-end.mjs           Claude Code SessionEnd hook (also fine by hand)
//   node tools/session-end.mjs --start   at session start in tools with no end hook: records what it finds
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

const START = "<!-- auto-resume:start -->";
const END = "<!-- auto-resume:end -->";

function git(root, ...args) {
  try {
    // trimEnd only: porcelain status lines start with a meaningful space.
    return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trimEnd();
  } catch {
    return "";
  }
}

export function snapshot(root) {
  const changed = git(root, "status", "--porcelain").split("\n").filter(Boolean).map((l) => l.slice(3)).filter((f) => !f.startsWith("_meta/"));
  return {
    branch: git(root, "rev-parse", "--abbrev-ref", "HEAD") || "(no git)",
    head: git(root, "log", "-1", "--format=%h %s") || "(no commits)",
    changed,
  };
}

export function record(root, { mode = "end", now = new Date() } = {}) {
  const handoff = join(root, "_meta", "HANDOFF.md");
  if (!existsSync(handoff)) return false;
  const s = snapshot(root);
  const sig = `${s.branch}|${s.head}|${s.changed.join(",")}`;
  const text = readFileSync(handoff, "utf8");
  if (text.includes(`<!-- state ${sig} -->`)) return false; // nothing moved since the last record
  const when = now.toISOString().slice(0, 16).replace("T", " ");
  const files = s.changed.slice(0, 15).map((f) => `  - ${f}`);
  if (s.changed.length > 15) files.push(`  - and ${s.changed.length - 15} more`);
  const block = [
    START,
    `<!-- state ${sig} -->`,
    `## Auto resume point (${mode === "start" ? "seen at session start" : "written when the session ended"}, ${when} UTC)`,
    "",
    "If this is newer than the Resume point above, the last session ended without a handoff: check these first.",
    `- Branch: ${s.branch}`,
    `- Last commit: ${s.head}`,
    `- Not committed: ${s.changed.length ? "" : "nothing"}`,
    ...files,
    END,
  ].join("\n");
  const re = new RegExp(`${START}[\\s\\S]*?${END}`);
  writeFileSync(handoff, re.test(text) ? text.replace(re, block) : `${text.trimEnd()}\n\n${block}\n`);
  timeline(root);
  const log = join(root, "_meta", "LOG.md");
  if (existsSync(log)) appendFileSync(log, `${when} | auto (${mode === "start" ? "session start" : "session end"}) | ${s.changed.length} file(s) not committed, last commit ${s.head.split(" ")[0]} | not checked | read the Auto resume point in _meta/HANDOFF.md\n`);
  return true;
}

// One dated index line per session that made commits, so recall finds work without reading files.
function timeline(root) {
  const f = join(root, "_meta", "TIMELINE.md");
  const head = git(root, "rev-parse", "--short", "HEAD");
  if (!existsSync(f) || !head) return;
  const last = readFileSync(f, "utf8").match(/\(to ([0-9a-f]{7,})\)[^\n]*\n?$/)?.[1];
  if (last === head) return;
  const range = last && git(root, "cat-file", "-t", last) ? [`${last}..HEAD`] : ["-5"];
  const subjects = git(root, "log", "--format=%s", ...range).split("\n").filter(Boolean);
  const files = git(root, "diff", "--name-only", last ? `${last}..HEAD` : "HEAD~1..HEAD").split("\n").filter(Boolean).slice(0, 6);
  const what = `${subjects.length} commit(s): ${subjects.slice(0, 3).join("; ").replace(/\|/g, "/")} (to ${head})`;
  appendFileSync(f, `${new Date().toISOString().slice(0, 10)} | session | ${what} | ${files.join(", ")}\n`);
}

// A phone preview tunnel must not outlive the session.
function closeTunnel() {
  for (const dir of [".claude", ".agents"]) {
    const script = join(homedir(), dir, "skills", "phone-preview", "tunnel.mjs");
    if (existsSync(script)) return spawnSync(process.execPath, [script, "stop"], { stdio: "ignore", timeout: 10000 });
  }
}

if (process.argv[1]?.endsWith("session-end.mjs")) {
  try {
    const root = git(process.cwd(), "rev-parse", "--show-toplevel") || process.cwd();
    const mode = process.argv.includes("--start") ? "start" : "end";
    if (mode === "end") closeTunnel();
    if (record(root, { mode }) && mode === "start") console.log("session-end: recorded the state found at start in _meta/HANDOFF.md");
  } catch {
    // Never block or fail the session over a record.
  }
  process.exit(0);
}
