#!/usr/bin/env node
// Finds where something was done or decided without reading the whole project.
// It searches the dated index (_meta/TIMELINE.md) first, then the log, handoff, decisions, lessons,
// stage outputs and commit messages, and prints the best matching lines with file:line pointers.
// The agent then opens only those lines. No model, no dependencies, runs in well under a second.
//
//   node tools/recall.mjs "magic link auth"          best matches
//   node tools/recall.mjs add decision "Switched login to magic links" --files src/auth/login.ts
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const HEADER = "# Timeline\n\nOne line per event, newest last: `YYYY-MM-DD | kind | what happened | files`.\nKinds: decision, ticket, bug, release, handoff, session. Search it with `node tools/recall.mjs \"<words>\"`.\n\n";

function root() {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return process.cwd();
  }
}

export function addEvent(dir, kind, what, files = "", date = new Date()) {
  const f = join(dir, "_meta", "TIMELINE.md");
  if (!existsSync(f)) writeFileSync(f, HEADER);
  appendFileSync(f, `${date.toISOString().slice(0, 10)} | ${kind} | ${what.replace(/\|/g, "/")} | ${files}\n`);
}

function sources(dir) {
  const list = ["_meta/TIMELINE.md", "_meta/LOG.md", "_meta/HANDOFF.md", "_meta/LESSONS.md"];
  const add = (sub) => {
    const d = join(dir, sub);
    if (existsSync(d)) for (const f of readdirSync(d, { recursive: true })) if (String(f).endsWith(".md")) list.push(`${sub}/${f}`.replace(/\\/g, "/"));
  };
  add("_meta/decisions");
  if (existsSync(join(dir, "stages"))) for (const s of readdirSync(join(dir, "stages"))) add(`stages/${s}/output`);
  return list.filter((f) => existsSync(join(dir, f)));
}

export function search(dir, query, max = 12) {
  const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  if (!words.length) return [];
  const hits = [];
  const score = (text) => words.filter((w) => text.toLowerCase().includes(w)).length;
  for (const f of sources(dir)) {
    const lines = readFileSync(join(dir, f), "utf8").split(/\r?\n/);
    // The index outranks everything else: it is short and every line is dated.
    const weight = f === "_meta/TIMELINE.md" ? 2 : f.startsWith("_meta/decisions") ? 1.5 : 1;
    lines.forEach((text, i) => {
      const s = text.trimStart().startsWith("<!--") ? 0 : score(text);
      if (s) hits.push({ where: `${f}:${i + 1}`, file: f, text: text.trim(), s: s * weight });
    });
  }
  try {
    const log = execFileSync("git", ["-C", dir, "log", "--format=%h %ad %s", "--date=short", "-500"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    for (const line of log.split("\n").filter(Boolean)) {
      const s = score(line);
      if (s) hits.push({ where: `commit ${line.split(" ")[0]}`, file: null, text: line, s });
    }
  } catch {
    // Not a git repo: the files are enough.
  }
  return hits.sort((a, b) => b.s - a.s).slice(0, max);
}

if (process.argv[1]?.endsWith("recall.mjs")) {
  const [cmd, ...rest] = process.argv.slice(2);
  const dir = root();
  if (cmd === "add") {
    const [kind, what] = rest;
    if (!kind || !what) {
      console.error('usage: recall.mjs add <kind> "<what happened>" [--files a,b]');
      process.exit(1);
    }
    addEvent(dir, kind, what, rest.includes("--files") ? rest[rest.indexOf("--files") + 1] : "");
    console.log("added to _meta/TIMELINE.md");
  } else {
    const hits = search(dir, [cmd, ...rest].join(" "));
    if (!hits.length) {
      console.log("recall: no match. Try other words, then `git log -S \"<word>\"`.");
      process.exit(1);
    }
    for (const h of hits) console.log(`${h.where}  ${h.text.slice(0, 160)}`);
    const files = [...new Set(hits.filter((h) => h.file && h.file !== "_meta/TIMELINE.md").map((h) => h.where))].slice(0, 5);
    if (files.length) console.log(`\nOpen only these lines: ${files.join(", ")}`);
  }
}
