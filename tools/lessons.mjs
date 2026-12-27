#!/usr/bin/env node
// Self-learning log for this project. Plain Node, no dependencies, works the same for every AI tool.
//
// Every miss is recorded automatically:
//   - tools/check-rules.mjs logs each rule it blocks (edit hook, pre-commit, commit-msg)
//   - tools/run-checks.mjs logs each lint or test that fails before a commit or push
//   - verifier, reviewer and the owner's corrections are logged by the agent with `log`
// The first confirmed miss of a kind becomes a lesson in _meta/LESSONS.md (the owner wants no
// mistake made twice). Misses a check already blocks are "guarded" and close after 14 quiet days;
// the rest stay open, with a proposed check in _meta/lessons/proposed-checks.md, until `resolve`.
// Agents read _meta/LESSONS.md at the start of every session.
//
// Usage:
//   node tools/lessons.mjs log <source> <kind> "<detail>" [--file path]
//        source: check-rules | checks | routing | verifier | reviewer | owner | agent
//   node tools/lessons.mjs mine            rebuild LESSONS.md and proposed-checks.md from the log
//   node tools/lessons.mjs status          print open lessons (run at session start)
//   node tools/lessons.mjs resolve <key> "<what now stops it>"   mark a lesson as encoded
//
// Nothing is logged when the env var CI is set (CI runners are thrown away) or LESSONS_OFF=1.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";

const RUN_ID = `${new Date().toISOString()}-${process.pid}`;

export function repoRoot() {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return process.cwd();
  }
}

function paths(root = repoRoot()) {
  return {
    events: join(root, "_meta", "lessons", "events.jsonl"),
    // Lessons mined from the owner's own chat transcripts stay on this machine (git-ignored):
    // they can hold client names or private words that must not be committed.
    local: join(root, "_meta", "lessons", "local-events.jsonl"),
    proposed: join(root, "_meta", "lessons", "proposed-checks.md"),
    lessons: join(root, "_meta", "LESSONS.md"),
  };
}

export function loggingOff() {
  return Boolean(process.env.CI) || process.env.LESSONS_OFF === "1";
}

export function logEvents(events, root) {
  if (loggingOff() || !events.length) return 0;
  const p = paths(root);
  mkdirSync(dirname(p.events), { recursive: true });
  const local = events.filter((e) => e.local);
  const shared = events.filter((e) => !e.local);
  const fmt = (list) => list.map((e) =>
    JSON.stringify({
      at: new Date().toISOString(),
      run: e.run || RUN_ID,
      source: e.source,
      kind: e.kind,
      detail: String(e.detail || "").slice(0, 300),
      file: e.file || null,
      type: e.type || "miss",
    }),
  );
  if (shared.length) appendFileSync(p.events, fmt(shared).join("\n") + "\n");
  if (local.length) appendFileSync(p.local, fmt(local).join("\n") + "\n");
  return events.length;
}

export function readEvents(root) {
  const p = paths(root);
  const text = [p.events, p.local].filter((f) => existsSync(f)).map((f) => readFileSync(f, "utf8")).join("\n");
  return text
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function proposalFor(source, kind) {
  if (source === "check-rules") {
    return `Agents keep producing code that breaks \`${kind}\`. The check already blocks it, so the gap is upstream: add a Gotchas line to AGENTS.md showing the right pattern, and clean up old examples the agents copy (\`node tools/check-rules.mjs --all\`).`;
  }
  if (source === "owner") {
    return `You (the owner) had to step in (\`${kind}\`). One time is enough to act. Read the examples in proposed-checks.md, find the shared cause, and encode it (rule, test, banned.json entry or AGENTS.md gotcha) with correct-the-pattern.`;
  }
  if (source === "routing") {
    return `\`${kind}\` tickets failed their checks on a lower model tier. \`tools/route.mjs pick ${kind}\` now starts them one tier higher. To make it the default, raise \`${kind}\` in _config/routing.json and resolve.`;
  }
  if (source === "checks") {
    return `The \`${kind}\` check failed when work was about to be committed or pushed, so work was treated as done before it passed. Run \`node tools/run-checks.mjs\` before saying done (prove-it-works). If the same test keeps failing, run same-bug-twice and add a regression test.`;
  }
  return `Repeated ${source} finding \`${kind}\`. Write a check that fails on it (a rule in tools/check-rules.mjs whose message names the fix, or a test), prove it fails on one of the examples below, then run \`node tools/lessons.mjs resolve ${source}:${kind} "<what now stops it>"\`.`;
}

// Sources whose misses a check already catches: the lesson is a reminder, not a missing check.
const GUARDED = new Set(["check-rules", "checks", "routing"]);
const QUIET_DAYS = 14;
const slug = (k) => String(k).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function mine(root, now = Date.now()) {
  const p = paths(root);
  const events = readEvents(root);
  const groups = new Map();
  for (const e of events) {
    const kind = slug(e.kind); // "UI overflow" and "ui-overflow" are one lesson
    const key = `${e.source}:${kind}`;
    if (!groups.has(key)) groups.set(key, { key, source: e.source, kind, misses: [], resolvedAt: null, resolution: null });
    const g = groups.get(key);
    if (e.type === "resolved") {
      g.resolvedAt = e.at;
      g.resolution = e.detail;
    } else {
      g.misses.push(e);
    }
  }

  const lessons = [];
  for (const g of groups.values()) {
    const after = g.resolvedAt ? g.misses.filter((m) => m.at > g.resolvedAt) : g.misses;
    const runs = new Set(after.map((m) => m.run));
    const totalRuns = new Set(g.misses.map((m) => m.run)).size;
    const last = g.misses[g.misses.length - 1]?.at;
    let status;
    if (g.resolvedAt && runs.size === 0) status = "encoded";
    else if (g.resolvedAt) status = "reopened"; // any miss after a fix reopens it
    else if (!GUARDED.has(g.source)) status = "open";
    else status = now - Date.parse(last) > QUIET_DAYS * 864e5 ? "closed" : "guarded";
    lessons.push({
      ...g,
      status,
      times: totalRuns,
      openRuns: runs.size,
      first: g.misses[0]?.at?.slice(0, 10),
      last: last?.slice(0, 10),
      examples: after.slice(-3),
      proposal: proposalFor(g.source, g.kind),
    });
  }
  const order = { reopened: 0, open: 1, guarded: 2, encoded: 3, closed: 4 };
  lessons.sort((a, b) => order[a.status] - order[b.status] || b.openRuns - a.openRuns);

  const shown = lessons.filter((l) => isLive(l));
  const open = shown.filter((l) => l.status !== "guarded");
  const md = [
    "# Lessons",
    "",
    "Written by `node tools/lessons.mjs mine` from `_meta/lessons/events.jsonl`. Do not edit by hand.",
    "Every agent reads this at the start of a session. A lesson is any confirmed miss, from its first time.",
    "",
  ];
  if (shown.length) {
    md.push("| Status | Key | Times | Last | What to do |", "|--------|-----|-------|------|------------|");
    for (const l of shown) md.push(`| ${l.status} | \`${l.key}\` | ${l.times} | ${l.last} | ${l.status === "guarded" ? `A check already blocks \`${l.kind}\`: write it right the first time.` : l.proposal} |`);
    md.push("");
  } else md.push("No misses yet.", "");
  const done = lessons.length - shown.length;
  if (done) md.push(`${done} closed lesson(s) are kept in \`_meta/lessons/events.jsonl\`.`, "");
  mkdirSync(dirname(p.lessons), { recursive: true });
  writeFileSync(p.lessons, md.join("\n"));

  const prop = [
    "# Proposed checks",
    "",
    "Open lessons that still need a deterministic check. The `intervention-miner` agent (or any agent running `correct-the-pattern`) works through this list, writes the check, proves it fails on an example, then runs `lessons.mjs resolve`.",
    "",
  ];
  for (const l of open) {
    prop.push(`## ${l.key} (${l.status}, ${l.openRuns} runs since last fix)`, "", l.proposal, "", "Recent examples:");
    for (const ex of l.examples) prop.push(`- ${ex.at.slice(0, 16)} ${ex.file ? `\`${ex.file}\` ` : ""}${ex.detail}`);
    prop.push("");
  }
  if (!open.length) prop.push("Nothing open.", "");
  writeFileSync(p.proposed, prop.join("\n"));
  return lessons;
}

export const isLive = (l) => l.status !== "encoded" && l.status !== "closed";

export function resolve(key, how, root) {
  const [source, ...rest] = key.split(":");
  const kind = slug(rest.join(":"));
  if (!source || !kind || !how) throw new Error('usage: resolve <source:kind> "<what now stops it>"');
  const p = paths(root);
  mkdirSync(dirname(p.events), { recursive: true });
  appendFileSync(p.events, JSON.stringify({ at: new Date().toISOString(), run: RUN_ID, source, kind, detail: how, file: null, type: "resolved" }) + "\n");
}

function main(argv) {
  const [cmd, ...args] = argv;
  if (cmd === "log") {
    const [source, kind, detail] = args;
    if (!source || !kind) {
      console.error('usage: lessons.mjs log <source> <kind> "<detail>" [--file path]');
      process.exit(1);
    }
    const fi = args.indexOf("--file");
    const n = logEvents([{ source, kind, detail, file: fi >= 0 ? args[fi + 1] : null }]);
    console.log(n ? `logged ${source}:${kind}` : "logging is off (CI or LESSONS_OFF=1)");
    return;
  }
  if (cmd === "mine") {
    const lessons = mine();
    const open = lessons.filter(isLive);
    console.log(`lessons: ${open.length} open, ${lessons.length - open.length} closed. See _meta/LESSONS.md and _meta/lessons/proposed-checks.md`);
    return;
  }
  if (cmd === "status") {
    const lessons = mine().filter(isLive);
    if (!lessons.length) {
      console.log("lessons: no open lessons.");
      return;
    }
    console.log(`lessons: ${lessons.length} open. Avoid these this session:`);
    for (const l of lessons) console.log(`- ${l.key} (${l.status}, ${l.times}x): ${l.status === "guarded" ? "a check blocks this; get it right first time" : l.proposal}`);
    return;
  }
  if (cmd === "resolve") {
    resolve(args[0], args[1]);
    mine();
    console.log(`resolved ${args[0]}`);
    return;
  }
  console.error("usage: lessons.mjs log|mine|status|resolve (see the top of this file)");
  process.exit(1);
}

const same = (a, b) => (process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);
if (process.argv[1] && same(resolvePath(fileURLToPath(import.meta.url)), resolvePath(process.argv[1]))) main(process.argv.slice(2));
