#!/usr/bin/env node
// Reads your own past AI coding chats for this project and logs every time you had to step in
// (a correction, a repeated instruction, "still not working" after "done", a redirect).
// Those go into the lessons log on this machine only, so repeats become lessons automatically.
//
// Sources:
//   Claude Code: ~/.claude/projects/<project folder with every non-letter/digit as "-">/*.jsonl
//   Codex: ~/.codex/sessions/**/*.jsonl (best effort; Codex's log format is not documented, so
//          only lines that carry the project folder path are read)
// Already-read lines are remembered in _meta/lessons/transcripts-seen.json (git-ignored).
//
//   node tools/mine-transcripts.mjs [--quiet] [--home DIR]
import { existsSync, readdirSync, readFileSync, writeFileSync, statSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { logEvents, readEvents, repoRoot } from "./lessons.mjs";

const args = process.argv.slice(2);
const quiet = args.includes("--quiet");
const home = args.includes("--home") ? args[args.indexOf("--home") + 1] : homedir();
const root = repoRoot();
const seenPath = join(root, "_meta", "lessons", "transcripts-seen.json");
const seen = existsSync(seenPath) ? JSON.parse(readFileSync(seenPath, "utf8")) : {};

// shortcut: guesses from wording, so it misses some step-ins and catches some that are not. Upgrade to a model
// that reads the message if the lessons it opens turn out to be noise.
export const CLASSES = [
  ["broken-after-done", /\b(still (not|no|doesn'?t|isn'?t|broken|failing|shows?|encounter|the same)|not working|(doesn'?t|didn'?t|(does|did) not) (work|update|show|load)|isn'?t (working|updating|showing|appearing|loading)|it'?s broken|same (error|issue|problem|bug)|error again|again and again|it fails|keeps (failing|stalling|crashing|breaking)|new problem|(found|another|see|encounter(ed)?) (an? |another )?(\w+ )?bug)\b/i],
  ["repeat", /\b(i (already )?told you|as i said|like i said|i said|i already did this|you forgot|you skipped|why didn'?t you|have you not|i asked you to)\b/i],
  ["correction", /^(no|nope|wrong)\b(?! (need|problem|worries|rush|thanks))|\b(that'?s (not|wrong)|not what i (asked|meant|wanted?)|you (missed|ignored)|(is|are) wrong|lots of mistakes|misaligned|not all?igned|out of place)\b/i],
  ["redirect", /\b(don'?t (use|like)|stop (doing|using)|use [\w.-]+,? not)\b/i],
];

export function classify(text) {
  for (const [name, re] of CLASSES) if (re.test(text)) return name;
  return null;
}

function humanText(obj) {
  // Claude Code: {"type":"user","message":{"role":"user","content": string | [{type:"text",text}]}}
  const msg = obj?.message;
  if (obj?.type === "user" && msg?.role === "user") {
    // Same record type, but not typed by the owner: skill text, chat summaries, prompts to subagents.
    if (obj.isMeta || obj.isCompactSummary || obj.isSidechain) return "";
    const c = msg.content;
    const text = typeof c === "string" ? c : Array.isArray(c) ? c.filter((b) => b?.type === "text").map((b) => b.text).join(" ") : "";
    return text;
  }
  // Codex (best effort): {"payload":{"type":"message","role":"user","content":[{"type":"input_text","text":...}]}}
  const pl = obj?.payload;
  if (pl?.type === "message" && pl?.role === "user" && Array.isArray(pl.content)) {
    return pl.content.map((b) => b?.text || "").join(" ");
  }
  return "";
}

function isMachineText(t) {
  return !t || /^\s*<(command-|local-command|system-reminder|task-notification|bash-|user-prompt-submit-hook)/.test(t) || t.startsWith("Caveat:");
}

function files(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) {
    const f = join(dir, n);
    const st = statSync(f);
    if (st.isDirectory()) {
      if (n !== "subagents") files(f, out);
    } else if (n.endsWith(".jsonl")) out.push(f);
  }
  return out;
}

const claudeDir = join(home, ".claude", "projects", root.replace(/[^A-Za-z0-9]/g, "-"));
const codexFiles = files(join(home, ".codex", "sessions"));
const sources = [...files(claudeDir).map((f) => ({ f, codex: false })), ...codexFiles.map((f) => ({ f, codex: true }))];

const events = [];
const logged = new Set(readEvents(root).map((e) => e.run));
for (const { f, codex } of sources) {
  const lines = readFileSync(f, "utf8").split(/\r?\n/);
  const start = seen[f] || 0;
  if (codex && !lines.slice(0, 50).some((l) => l.includes(root) || l.includes(root.replace(/\//g, "\\\\")))) {
    seen[f] = lines.length;
    continue;
  }
  for (let i = start; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    let obj;
    try {
      obj = JSON.parse(lines[i]);
    } catch {
      continue;
    }
    // Pasted text is someone else's words. Phones type a curly apostrophe.
    const text = humanText(obj).replace(/<pasted_content[\s\S]*?(<\/pasted_content[^>]*>|$)/g, "").trim();
    if (isMachineText(text)) continue;
    const cls = classify(text.replaceAll("’", "'"));
    // A resumed chat copies its old messages into a new file, with the same uuid.
    const run = obj.uuid || `${f}#${i}`;
    if (!cls || logged.has(run)) continue;
    logged.add(run);
    events.push({ source: "owner", kind: cls, detail: text.slice(0, 160), local: true, run });
  }
  seen[f] = lines.length;
}

logEvents(events, root);
mkdirSync(dirname(seenPath), { recursive: true });
writeFileSync(seenPath, JSON.stringify(seen, null, 0));
if (!quiet || events.length) console.log(`mine-transcripts: ${events.length} new step-ins logged from ${sources.length} transcript file(s).`);
