// Proves the rule checker's data-driven rules and the transcript miner.
// Run: node --test tools/
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const env = { ...process.env, CI: "", LESSONS_OFF: "" };

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), "rules-"));
  mkdirSync(join(dir, "tools"));
  for (const f of ["lessons.mjs", "check-rules.mjs", "mine-transcripts.mjs"]) cpSync(join(here, f), join(dir, "tools", f));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}
const run = (dir, ...args) => spawnSync(process.execPath, args, { cwd: dir, env, encoding: "utf8" });
const write = (dir, rel, text) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), text);
};

test("an entry an agent adds to _config/banned.json blocks the pattern in scope only", () => {
  const dir = sandbox();
  write(dir, "_config/banned.json", JSON.stringify({ banned: [{ id: "no-useeffect", pattern: "\\buseEffect\\(", paths: ["src/"], message: "Derive state instead." }] }));
  write(dir, "src/a.tsx", "useEffect(() => {}, []);\n");
  write(dir, "scripts/b.tsx", "useEffect(() => {}, []);\n");
  const r = run(dir, "tools/check-rules.mjs", "src/a.tsx", "scripts/b.tsx");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[banned-pattern\] src\/a\.tsx:1 .*no-useeffect: Derive state instead\./);
  assert.doesNotMatch(r.stderr, /scripts\/b\.tsx/);
});

test("_config/boundaries.json blocks imports across a boundary", () => {
  const dir = sandbox();
  write(dir, "_config/boundaries.json", JSON.stringify({ boundaries: [{ id: "ui-not-db", from: "src/ui/", to: "src/db/", message: "Go through src/services/." }] }));
  write(dir, "src/ui/page.ts", 'import { q } from "../db/client";\n');
  write(dir, "src/services/s.ts", 'import { q } from "../db/client";\n');
  const r = run(dir, "tools/check-rules.mjs", "src/ui/page.ts", "src/services/s.ts");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[boundary\] src\/ui\/page\.ts:1 .*ui-not-db/);
  assert.doesNotMatch(r.stderr, /src\/services\/s\.ts/);
});

test("an exception stops working after its until= date", () => {
  const dir = sandbox();
  write(dir, "tests/a.test.js", `// check-rules-allow: no-skipped-tests waiting on vendor fix until=2020-01-01\nit.${"skip"}("x", () => {});\n`);
  assert.equal(run(dir, "tools/check-rules.mjs", "tests/a.test.js").status, 1);
  write(dir, "tests/a.test.js", `// check-rules-allow: no-skipped-tests waiting on vendor fix until=2999-01-01\nit.${"skip"}("x", () => {});\n`);
  assert.equal(run(dir, "tools/check-rules.mjs", "tests/a.test.js").status, 0);
});

test("SKILL.md must match its folder name so every tool can load it", () => {
  const dir = sandbox();
  write(dir, ".agents/skills/good/SKILL.md", "---\nname: good\ndescription: Use when testing.\n---\nBody\n");
  write(dir, ".agents/skills/bad/SKILL.md", "---\nname: other\ndescription: Use when testing.\n---\nBody\n");
  const r = run(dir, "tools/check-rules.mjs", ".agents/skills/good/SKILL.md", ".agents/skills/bad/SKILL.md");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[skill-format\] \.agents\/skills\/bad\/SKILL\.md/);
  assert.doesNotMatch(r.stderr, /skills\/good/);
});

test("the owner's repeated step-ins in past chats become a local lesson", () => {
  const dir = sandbox();
  const home = mkdtempSync(join(tmpdir(), "home-"));
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: dir, encoding: "utf8" }).trim();
  const proj = join(home, ".claude", "projects", root.replace(/[^A-Za-z0-9]/g, "-"));
  mkdirSync(proj, { recursive: true });
  const msg = (text) => JSON.stringify({ type: "user", message: { role: "user", content: text } });
  writeFileSync(join(proj, "s1.jsonl"), [msg("add a login page"), msg("it's still not working after you said done"), msg("<command-name>/clear</command-name>")].join("\n") + "\n");
  writeFileSync(join(proj, "s2.jsonl"), [msg("the login is still broken")].join("\n") + "\n");
  const r = run(dir, "tools/mine-transcripts.mjs", "--home", home);
  assert.match(r.stdout, /2 new step-ins/);
  run(dir, "tools/lessons.mjs", "mine");
  assert.match(readFileSync(join(dir, "_meta", "LESSONS.md"), "utf8"), /\| open \| `owner:broken-after-done` \| 2 \|/);
  assert.match(readFileSync(join(dir, "_meta", "lessons", "local-events.jsonl"), "utf8"), /still broken/);
  assert.equal(require_none(dir), true, "owner words never go to the shared, committed log");
  assert.match(run(dir, "tools/mine-transcripts.mjs", "--home", home).stdout, /0 new step-ins/, "lines are read once");
});

test("only the owner's own words count as step-ins, and each message counts once", () => {
  const dir = sandbox();
  const home = mkdtempSync(join(tmpdir(), "home-"));
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: dir, encoding: "utf8" }).trim();
  const proj = join(home, ".claude", "projects", root.replace(/[^A-Za-z0-9]/g, "-"));
  mkdirSync(join(proj, "s1", "subagents"), { recursive: true });
  let id = 0;
  const msg = (text, extra) => JSON.stringify({ type: "user", uuid: `u${id++}`, message: { role: "user", content: text }, ...extra });
  const bad = "it's still not working";
  const real = [bad, "No, use the other sheet", "I found another bug in the menu", "the page still shows the old logo", "don’t use the test sheet", "as I said, only Instagram"];
  const notStepIns = ["try again", "check the logs again", "put an icon instead of a button", "no need for the demo", "yes, fix the login bug and test it", "is the site still up?", `what is this? <pasted_content id="1">${bad}</pasted_content>`];
  const lines = [...real, ...notStepIns].map((t) => msg(t));
  writeFileSync(join(proj, "s1.jsonl"), [...lines, msg(bad, { isMeta: true }), msg(bad, { isCompactSummary: true }), msg(bad, { isSidechain: true })].join("\n") + "\n");
  writeFileSync(join(proj, "s1", "subagents", "a.jsonl"), msg(bad) + "\n");
  writeFileSync(join(proj, "s2.jsonl"), lines.join("\n") + "\n"); // a resumed chat repeats the old messages
  run(dir, "tools/mine-transcripts.mjs", "--home", home);
  writeFileSync(join(proj, "s3.jsonl"), lines.join("\n") + "\n"); // resumed again, after the first scan
  run(dir, "tools/mine-transcripts.mjs", "--home", home);
  const logged = readFileSync(join(dir, "_meta", "lessons", "local-events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l).detail);
  assert.deepEqual(logged.sort(), [...real].sort());
});

test("no-tunnel-links blocks live ngrok links and authtokens, not docs placeholders", () => {
  const dir = sandbox();
  // Joined from pieces so this file does not trip the rule it tests.
  const host = (sub, tld) => `https://${sub}.${tld}`;
  const token = ["2abcDEF", "ghiJKL1234567890", "mnopQRstuvWX"].join("_");
  const bad = {
    "a.md": `Open ${host("3f9a-120-28", "ngrok-free.app")} on your phone`,
    "b.js": `const url = "${host("brave-otter", "ngrok-free.dev")}/login";`,
    "c.md": `see ${host("myapp", "ngrok.app")} and tcp://${["0", "tcp", "ngrok", "io"].join(".")}:12345`,
    "d.env.sample": `NGROK_AUTHTOKEN=${token}`,
    "e.yml": `authtoken: ${token}`,
    "f.sh": `ngrok config add-authtoken ${token}`,
  };
  const good = {
    "a.md": "The link looks like https://<sub>.ngrok-free.app and needs a password.",
    "b.md": `Example: ${host("example", "ngrok.app")} or ${host("your-name", "ngrok-free.dev")}`,
    "c.sh": "ngrok config add-authtoken <token>  # typed by the owner",
    "d.yml": "authtoken: ${NGROK_AUTHTOKEN}",
    "e.md": "Install from https://ngrok.com/download and https://dashboard.ngrok.com/get-started/your-authtoken",
    "f.md": `${host("demo-site", "ngrok.app")} <!-- check-rules-allow: no-tunnel-links dead demo link for docs -->`,
  };
  for (const [name, text] of Object.entries(bad)) write(dir, `bad/${name}`, text + "\n");
  for (const [name, text] of Object.entries(good)) write(dir, `good/${name}`, text + "\n");
  const r = run(dir, "tools/check-rules.mjs", ...Object.keys(bad).map((n) => `bad/${n}`), ...Object.keys(good).map((n) => `good/${n}`));
  assert.equal(r.status, 1);
  const flagged = [...new Set([...r.stderr.matchAll(/^\[no-tunnel-links\] (\S+):\d+/gm)].map((m) => m[1]))];
  assert.deepEqual(flagged, Object.keys(bad).map((n) => `bad/${n}`));
  assert.match(r.stderr, /Links go in the chat only/);
  assert.ok(!readFileSync(join(dir, "_meta", "lessons", "events.jsonl"), "utf8").includes(token), "the token is never copied into the committed log");
});

function require_none(dir) {
  try {
    return !/still/.test(readFileSync(join(dir, "_meta", "lessons", "events.jsonl"), "utf8"));
  } catch {
    return true;
  }
}

test("a Supabase anon key is public, a service_role key or another issuer's token is a secret", () => {
  const dir = sandbox();
  const jwt = (claims) => ["eyJhbGciOiJIUzI1NiJ9", Buffer.from(JSON.stringify(claims)).toString("base64url"), "c2lnbmF0dXJlLXRlc3Q"].join(".");
  write(dir, "anon.json", JSON.stringify({ KEY: jwt({ iss: "supabase", role: "anon" }) }));
  write(dir, "service.json", JSON.stringify({ KEY: jwt({ iss: "supabase", role: "service_role" }) }));
  write(dir, "other.json", JSON.stringify({ KEY: jwt({ iss: "someone", role: "anon" }) }));
  const r = run(dir, "tools/check-rules.mjs", "anon.json", "service.json", "other.json");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[no-secrets\] service\.json/);
  assert.match(r.stderr, /\[no-secrets\] other\.json/);
  assert.doesNotMatch(r.stderr, /anon\.json/);
});
