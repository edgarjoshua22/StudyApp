#!/usr/bin/env node
// Project rule checker. Plain Node, no dependencies, works on Windows, macOS and Linux.
// Every rule here exists because the owner had to correct an AI agent for it more than once.
// The kit's FINDINGS.md lists the evidence for each rule.
//
// Usage:
//   node tools/check-rules.mjs                 check files changed vs HEAD (plus untracked)
//   node tools/check-rules.mjs --all           check every file git does not ignore
//   node tools/check-rules.mjs --staged        check staged files (git pre-commit hook)
//   node tools/check-rules.mjs --changed --stop   same as default, exit 2 for Claude Code Stop hook
//   node tools/check-rules.mjs --hook          read a Claude Code hook JSON on stdin, check that one file, exit 2 on problems
//   node tools/check-rules.mjs --commit-msg F  check a commit message file
//   node tools/check-rules.mjs path [path...]  check the given files
//
// Exceptions: put `check-rules-allow: <rule-id> <reason of three words or more>` on the same line
// or the line above. The reason is required so every exception says why.

import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { basename, extname, join, relative, sep } from "node:path";
import { logEvents } from "./lessons.mjs";

const SELF = "tools/check-rules.mjs";
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".venv", "venv", "__pycache__", ".next", "coverage"]);
const CODE_EXT = new Set([".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".gs", ".dart", ".go", ".java", ".kt", ".rs", ".cs", ".php", ".rb", ".swift", ".vue", ".svelte"]);

const RULES = {
  "no-secrets": "Possible secret in a file. Move it to the secrets folder or env vars and rotate it if it was ever committed.",
  "no-secret-files": "Secret-bearing file is in the repo. Add it to .gitignore and remove it from git.",
  "no-skipped-tests": "Skipped or focused test. Fix the test or delete it; do not hide it.",
  "no-excuse-comments": "Comment excuses unfinished work. Finish it, or record it in _meta/HANDOFF.md and remove the comment.",
  "no-silenced-checks": "Type or lint check silenced without a reason. Fix the cause, or name the rule and the reason.",
  "context-size": "Instruction file is too long for agents to follow reliably. Move detail into references/ or skills.",
  "no-ai-attribution": "AI attribution in a commit message. The owner is the only author.",
  "no-god-files": "Code file is over 1000 lines. Split it by feature so agents can change it safely.",
  "banned-pattern": "Banned in this project (_config/banned.json). The message says what to do instead.",
  "boundary": "Import crosses a boundary in _config/boundaries.json. The message says the allowed path.",
  "skill-format": "SKILL.md frontmatter breaks the Agent Skills format other tools need.",
  "no-tunnel-links": "ngrok tunnel link or authtoken in a file. Links go in the chat only, so delete it; rotate the authtoken in the ngrok dashboard if it was ever committed.",
};

const SECRET_NAME = "(?:password|passwd|api[_-]?key|secret(?:[_-]?key)?|access[_-]?token|auth[_-]?token)";
const SECRET_PATTERNS = [
  /sk-ant-[A-Za-z0-9_-]{20,}/,
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bghp_[A-Za-z0-9]{36}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{30,}/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
  /\b[sr]k_live_[A-Za-z0-9]{16,}/,
  /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  new RegExp(`${SECRET_NAME}["']?\\s*[:=]\\s*["']([^"'\\s]{8,})["']`, "i"),
];
// YAML values are often unquoted; a leading $ or { is a reference, not a value.
const YAML_SECRET = new RegExp(`${SECRET_NAME}["']?\\s*[:=]\\s*([^\\s"'#$\{\\[<&*!|>][^\\s"'#]{7,})\\s*(?:#.*)?$`, "i");
const PLACEHOLDER = /process\.env|os\.environ|getenv|\{\{|\$\{|<your|^your[_-]|example|placeholder|xxxx/i;

// Supabase's anon key is a JWT made to ship inside the app. Any other role (service_role) is still a secret.
function isPublicAnonKey(value) {
  try {
    const claims = JSON.parse(Buffer.from(value.split(".")[1], "base64url").toString("utf8"));
    return claims.iss === "supabase" && claims.role === "anon";
  } catch {
    return false;
  }
}

function hasSecret(line, ext) {
  const patterns = ext === ".yml" || ext === ".yaml" ? [...SECRET_PATTERNS, YAML_SECRET] : SECRET_PATTERNS;
  return patterns.some((re) =>
    [...line.matchAll(new RegExp(re.source, re.flags + "g"))].some(([whole, value = whole]) =>
      // JSON holds UI labels ("password": "Passwort") and has no comments for an exception, so skip plain words there.
      !PLACEHOLDER.test(value) && !isPublicAnonKey(value) && !(ext === ".json" && /^\p{L}+$/u.test(value))));
}

// A live tunnel link lets anyone reach the owner's PC while it is open. <sub> and example/your placeholders stay allowed for docs.
const TUNNEL_URL = /\b(?:https?|wss?|tcp|tls):\/\/([a-z0-9-]+)(?:\.[a-z0-9-]+)*\.ngrok(?:-free)?\.(?:app|dev|io)\b/gi;
const NGROK_TOKEN = [
  /ngrok[_-]?auth[_-]?token["']?\s*[:=]\s*["']?([A-Za-z0-9_]{20,})/gi,
  /^\s*authtoken["']?\s*:\s*["']?([A-Za-z0-9_]{20,})/gi,
  /add-authtoken\s+["']?([A-Za-z0-9_]{20,})/gi,
];
function hasTunnelLink(line) {
  return [...line.matchAll(TUNNEL_URL)].some(([, sub]) => !/^(?:example|your)/i.test(sub)) ||
    NGROK_TOKEN.some((re) => [...line.matchAll(re)].some(([, value]) => !PLACEHOLDER.test(value)));
}

const SKIP_TEST_PATTERNS = [
  /\b(?:it|test|describe|context)\.(?:skip|only|todo)\s*\(/,
  /@pytest\.mark\.skip\b(?!if)/,
  /\bpytest\.skip\s*\(/,
  /@unittest\.skip\b/,
];
// JS/TS only, and not after a dot: model.fit(X) is not a focused test.
const JS_EXT = new Set([".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".vue", ".svelte"]);
const JS_SKIP_TEST = /(?<![.\w$])(?:x(?:it|test|describe)|f(?:it|describe))\s*\(/;

const EXCUSE_PATTERNS = [
  // (?<!:) keeps the // in a web address from counting as a comment.
  // "temporary" alone is normal English (temporary file, temporary redirect), so match it only as an excuse.
  /(?:(?<!:)\/\/|#|\/\*|<!--|--)\s*temporary\s*(?:[:.!,-]|\*\/|$)/i,
  /(?:(?<!:)\/\/|#|\/\*|<!--|--)\s*.*\b(?:temporary (?:fix|hack|patch|workaround|solution|stub|mock|code|implementation)|temporarily (?:disabl|skip|remov|comment|hard-?cod|bypass|ignor|mock|stub|turn)\w*|(?:disabled|skipped|removed|commented out|hard-?coded|bypassed|ignored|mocked|stubbed) temporarily|(?:this|it) is (?:only |just )?temporary)\b/i,
  /(?:(?<!:)\/\/|#|\/\*|<!--|--)\s*.*\b(?:for now|quick hack|hack:|will fix later|fix later|placeholder (?:impl|logic|implementation)|not needed for (?:the )?tests?|skip(?:ping)? (?:this|it) for now|mock(?:ed)? for now|stub(?:bed)? for now|good enough for now)\b/i,
  /(?:\/\/|#|\/\*)\s*(?:TODO|FIXME|XXX|HACK)\b(?!.*HANDOFF)/,
];

const SILENCE_PATTERNS = [
  /@ts-(?:ignore|nocheck)\b(?!.*\S{3,}\s+\S{3,}\s+\S{3,})/,
  /eslint-disable(?:-next-line|-line)?(?![^\n]*--\s*\S)/,
  /#\s*type:\s*ignore(?!\[)/,
  /#\s*noqa(?!:\s*[A-Z]+\d+)/,
  /#\s*pragma:\s*no cover(?!.*\S{3,}\s+\S{3,})/,
];

const AI_ATTRIBUTION = [
  /co-authored-by:.*(?:claude|anthropic|openai|codex|chatgpt|gemini|copilot|cursor|grok|noreply@anthropic\.com)/i,
  /generated (?:with|by) \[?(?:claude|chatgpt|codex|gemini|copilot|cursor|grok)/i,
  /🤖\s*generated/i,
  /^claude-session:/im,
];

function git(args) {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null;
  }
}

function norm(p) {
  return p.split(sep).join("/");
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(norm(relative(process.cwd(), full)));
  }
  return out;
}

// -z: without it git escapes accented names and the file is never found.
function listFiles(mode) {
  if (mode === "all") {
    const tracked = git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
    return tracked !== null ? tracked.split("\0").filter(Boolean) : walk(process.cwd());
  }
  if (mode === "staged") {
    const staged = git(["diff", "--cached", "--name-only", "-z", "--diff-filter=ACMR"]);
    if (staged === null) {
      process.stderr.write("check-rules: git could not list the staged files. Run git status here to see why.\n");
      process.exit(1);
    }
    return staged.split("\0").filter(Boolean);
  }
  const changed = git(["diff", "--name-only", "-z", "--diff-filter=ACMR", "HEAD"]);
  const untracked = git(["ls-files", "-z", "--others", "--exclude-standard"]);
  if (changed === null && untracked === null) return walk(process.cwd());
  return [...new Set([...(changed || "").split("\0"), ...(untracked || "").split("\0")])].filter(Boolean);
}

// An exception may carry an expiry: `check-rules-allow: <rule> <reason> until=YYYY-MM-DD`.
// After that date the exception stops working and the rule fires again.
function allowed(lines, i, rule) {
  const re = new RegExp(`check-rules-allow:\\s*${rule}\\s+(\\S+\\s+\\S+\\s+\\S+)`);
  for (const line of [lines[i], i > 0 ? lines[i - 1] : ""]) {
    if (!re.test(line)) continue;
    const until = line.match(/until=(\d{4}-\d{2}-\d{2})/);
    if (until && until[1] < new Date().toISOString().slice(0, 10)) return false;
    return true;
  }
  return false;
}

function loadJson(rel, key) {
  const p = join(process.cwd(), rel);
  if (!existsSync(p)) return [];
  try {
    return JSON.parse(readFileSync(p, "utf8"))[key] || [];
  } catch {
    return [];
  }
}
const BANNED = loadJson("_config/banned.json", "banned").map((b) => ({ ...b, re: new RegExp(b.pattern) }));
const BOUNDARIES = loadJson("_config/boundaries.json", "boundaries");
const IMPORT_RE = /(?:import\s[^'"]*from\s*|import\s*\(\s*|require\s*\(\s*|^\s*from\s+|^\s*import\s+)['"]?([^'"\s)]+)/;

function resolveImport(fromPath, spec) {
  if (!spec.startsWith(".")) return spec;
  const parts = fromPath.split("/").slice(0, -1);
  for (const seg of spec.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== ".") parts.push(seg);
  }
  return parts.join("/");
}

function isTestFile(p) {
  return /(^|\/)(tests?|__tests__|spec)\//.test(p) || /\.(test|spec)\.[a-z]+$/.test(p) || /(^|\/)test_[^/]+\.py$/.test(p);
}

// staged: read the copy git will commit; the file on disk may differ or be gone.
function checkFile(p, staged = false) {
  const problems = [];
  const path = norm(p);
  if (path === SELF || path.endsWith("/" + SELF)) return problems;
  if (path.split("/").some((part) => SKIP_DIRS.has(part))) return problems;
  if (!staged && (!existsSync(p) || !statSync(p).isFile())) return problems;

  const name = basename(path);
  if ((/^\.env(\..+)?$/.test(name) && name !== ".env.example") || /\.(pem|key|p12|pfx)$/.test(name)) {
    problems.push({ rule: "no-secret-files", path, line: 0, text: name });
  }

  let text;
  try {
    text = staged ? git(["cat-file", "blob", `:0:${p}`]) : statSync(p).size > 1_000_000 ? null : readFileSync(p, "utf8");
  } catch {
    return problems;
  }
  if (text === null || text.length > 1_000_000 || text.includes("\u0000")) return problems;
  const lines = text.split(/\r?\n/);
  const ext = extname(path).toLowerCase();
  const isCode = CODE_EXT.has(ext);

  lines.forEach((line, i) => {
    const add = (rule) => {
      if (!allowed(lines, i, rule)) problems.push({ rule, path, line: i + 1, text: line.trim().slice(0, 160) });
    };
    if (hasSecret(line, ext)) add("no-secrets");
    if (hasTunnelLink(line)) add("no-tunnel-links");
    if (!isCode) return;
    if (isTestFile(path) && (SKIP_TEST_PATTERNS.some((re) => re.test(line)) || (JS_EXT.has(ext) && JS_SKIP_TEST.test(line)))) add("no-skipped-tests");
    if (EXCUSE_PATTERNS.some((re) => re.test(line))) add("no-excuse-comments");
    for (const b of BANNED) {
      const inScope = !b.paths || b.paths.some((pre) => path.startsWith(pre));
      if (inScope && b.re.test(line) && !allowed(lines, i, "banned-pattern")) {
        problems.push({ rule: "banned-pattern", path, line: i + 1, text: `${b.id}: ${b.message}` });
      }
    }
    const imp = line.match(IMPORT_RE);
    if (imp) {
      const target = resolveImport(path, imp[1]);
      for (const bd of BOUNDARIES) {
        if (path.startsWith(bd.from) && (target.startsWith(bd.to) || target.includes("/" + bd.to)) && !allowed(lines, i, "boundary")) {
          problems.push({ rule: "boundary", path, line: i + 1, text: `${bd.id}: ${bd.message}` });
        }
      }
    }
    if (SILENCE_PATTERNS.some((re) => re.test(line))) add("no-silenced-checks");
  });

  if (isCode && !isTestFile(path) && lines.length > 1000 && !/check-rules-allow:\s*no-god-files\s+\S+\s+\S+\s+\S+/.test(lines.slice(0, 5).join("\n"))) {
    problems.push({ rule: "no-god-files", path, line: 0, text: `${lines.length} lines, limit 1000` });
  }

  if (/(^|\/)SKILL\.md$/.test(path)) {
    const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const name = fm && fm[1].match(/^name:\s*(.+)$/m);
    const desc = fm && fm[1].match(/^description:\s*(.+)$/m);
    const folder = path.split("/").slice(-2, -1)[0];
    if (!fm || !name || !desc) problems.push({ rule: "skill-format", path, line: 1, text: "needs frontmatter with name and description" });
    else {
      if (name[1].trim() !== folder) problems.push({ rule: "skill-format", path, line: 1, text: `name "${name[1].trim()}" must match folder "${folder}"` });
      if (desc[1].trim().length > 1024) problems.push({ rule: "skill-format", path, line: 1, text: `description is ${desc[1].trim().length} chars, limit 1024` });
    }
  }

  const limits = [
    [/(^|\/)(AGENTS|CLAUDE|GEMINI)\.md$/, 200],
    [/(^|\/)CONTEXT\.md$/, 80],
    [/(^|\/)stages\/[^/]+\/references\/[^/]+\.md$/, 200],
    [/(^|\/)SKILL\.md$/, 500],
  ];
  for (const [re, max] of limits) {
    if (re.test(path) && lines.length > max) {
      problems.push({ rule: "context-size", path, line: 0, text: `${lines.length} lines, limit ${max}` });
    }
  }
  return problems;
}

function checkCommitMsg(file) {
  const text = readFileSync(file, "utf8");
  const body = text.split(/\r?\n/).filter((l) => !l.startsWith("#")).join("\n");
  return AI_ATTRIBUTION.some((re) => re.test(body))
    ? [{ rule: "no-ai-attribution", path: "commit message", line: 0, text: body.split("\n").find((l) => AI_ATTRIBUTION.some((re) => re.test(l))) || "" }]
    : [];
}

function report(problems) {
  for (const pr of problems) {
    const where = pr.line ? `${pr.path}:${pr.line}` : pr.path;
    process.stderr.write(`[${pr.rule}] ${where}  ${pr.text}\n  -> ${RULES[pr.rule]}\n`);
  }
  if (problems.length) {
    process.stderr.write(`\ncheck-rules: ${problems.length} problem(s). Exception format: check-rules-allow: <rule-id> <reason in three or more words>\n`);
  }
}

async function readStdin() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

async function readHookInput() {
  if (process.stdin.isTTY) return {};
  try {
    return JSON.parse(await readStdin()) || {};
  } catch {
    return {};
  }
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (f) => args.includes(f);
  let problems = [];
  let failCode = 1;

  if (flag("--commit-msg")) {
    problems = checkCommitMsg(args[args.indexOf("--commit-msg") + 1]);
  } else if (flag("--hook")) {
    failCode = 2;
    const input = await readHookInput();
    const file = input.tool_input?.file_path || input.tool_input?.path;
    if (file) {
      const rel = norm(relative(process.cwd(), file));
      problems = checkFile(rel.startsWith("..") ? file : rel);
    }
  } else {
    if (flag("--stop")) {
      failCode = 2;
      // Already sent back once this turn. Blocking again could loop on a problem Claude was not asked to fix.
      if ((await readHookInput()).stop_hook_active) process.exit(0);
    }
    const paths = args.filter((a) => !a.startsWith("--"));
    const mode = flag("--all") ? "all" : flag("--staged") ? "staged" : "changed";
    const files = paths.length ? paths : listFiles(mode);
    for (const f of files) problems.push(...checkFile(f, mode === "staged" && !paths.length));

    if (mode === "staged" && !paths.length) {
      const touchedCode = files.some((f) => /^(src|tests|app|lib|pipeline|packages)\//.test(f));
      const touchedHandoff = files.includes("_meta/HANDOFF.md");
      const stat = git(["diff", "--cached", "--numstat"]) || "";
      const changedLines = stat.split("\n").filter(Boolean).reduce((n, l) => {
        const [a, d] = l.split("\t");
        return n + (Number(a) || 0) + (Number(d) || 0);
      }, 0);
      if (changedLines > 400) {
        process.stderr.write(`check-rules: note: this commit changes ${changedLines} lines. Smaller commits are easier to review and revert; split it if you can.\n`);
      }
      if (touchedCode && !touchedHandoff) {
        process.stderr.write("check-rules: note: code changed but _meta/HANDOFF.md did not. Update the resume point before you stop.\n");
      }
    }
  }

  report(problems);
  if (problems.length && !flag("--no-log")) {
    // Self-learning: every blocked problem is recorded; repeats become lessons (tools/lessons.mjs).
    // events.jsonl is committed, so a line that holds a secret is never copied into it.
    const secretLines = new Set(problems.filter((pr) => pr.rule === "no-secrets" || pr.rule === "no-tunnel-links").map((pr) => `${pr.path}:${pr.line}`));
    logEvents(problems.map((pr) => ({ source: "check-rules", kind: pr.rule, detail: secretLines.has(`${pr.path}:${pr.line}`) ? "(line hidden, it holds a possible secret)" : pr.text, file: pr.path === "commit message" ? null : pr.path })));
  }
  process.exit(problems.length ? failCode : 0);
}

main();
