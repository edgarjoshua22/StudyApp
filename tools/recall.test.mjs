// Proves recall finds a decision from the dated index and points at the file and line, and that
// `add` appends a dated index line. Run: node --test "tools/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addEvent, search } from "./recall.mjs";

function project() {
  const dir = mkdtempSync(join(tmpdir(), "recall-"));
  mkdirSync(join(dir, "_meta", "decisions"), { recursive: true });
  writeFileSync(join(dir, "_meta", "LOG.md"), "2026-08-01 | claude | billing work | none | next\n");
  writeFileSync(join(dir, "_meta", "decisions", "0023-magic-links.md"), "# Magic links\n\nWe switched login to magic links because resets were the top ticket.\n");
  return dir;
}

test("the index line ranks first and the decision line is pointed to by file and line", () => {
  const dir = project();
  addEvent(dir, "decision", "Switched login to magic links", "src/auth/login.ts", new Date("2026-08-14"));
  const hits = search(dir, "login magic links");
  assert.equal(hits[0].where, "_meta/TIMELINE.md:6");
  assert.match(hits[0].text, /^2026-08-14 \| decision \| Switched login to magic links/);
  assert.ok(hits.some((h) => h.where === "_meta/decisions/0023-magic-links.md:3"));
  assert.ok(!hits.some((h) => h.where.startsWith("_meta/LOG.md")), "unrelated lines are not returned");
});

test("add keeps the table shape when the text has a pipe", () => {
  const dir = project();
  addEvent(dir, "bug", "fixed a | b", "", new Date("2026-09-01"));
  assert.match(readFileSync(join(dir, "_meta", "TIMELINE.md"), "utf8"), /2026-09-01 \| bug \| fixed a \/ b \| \n$/);
});
