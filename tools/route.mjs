#!/usr/bin/env node
// Picks the model tier for a ticket and learns from failures. A kind that failed its checks once on
// a tier starts one tier higher from then on (logged as a lesson), so routing improves by itself.
//
//   node tools/route.mjs pick <kind> [--tool claude]       prints: <tier> <model>
//   node tools/route.mjs escalate <kind> <tier> "<what failed>" [--tool claude]
//        prints the next tier and model; exits 2 when even the strong tier failed (re-split or ask the owner)
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { logEvents, readEvents, repoRoot } from "./lessons.mjs";

export function config(root) {
  const f = join(root, "_config", "routing.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : { order: ["fast", "standard", "strong"], tiers: {}, kinds: {} };
}

export function pick(root, kind) {
  const cfg = config(root);
  let i = Math.max(0, cfg.order.indexOf(cfg.kinds[kind] || "standard"));
  const events = readEvents(root).filter((e) => e.source === "routing" && e.kind === kind);
  const resolvedAt = events.filter((e) => e.type === "resolved").map((e) => e.at).sort().pop() || "";
  for (const e of events) {
    if (e.type === "resolved" || e.at < resolvedAt) continue;
    const to = cfg.order.indexOf(String(e.detail).split("->")[1]?.split(" ")[0]);
    if (to > i) i = to;
  }
  return cfg.order[i];
}

const model = (root, tier, tool) => config(root).tiers[tier]?.[tool] || `(set a ${tool} model for "${tier}" in _config/routing.json)`;

if (process.argv[1]?.endsWith("route.mjs")) {
  const [cmd, kind, tier, why = ""] = process.argv.slice(2);
  const tool = process.argv.includes("--tool") ? process.argv[process.argv.indexOf("--tool") + 1] : "claude";
  const root = repoRoot();
  if (cmd === "pick" && kind) {
    const t = pick(root, kind);
    console.log(`${t} ${model(root, t, tool)}`);
  } else if (cmd === "escalate" && kind && tier) {
    const order = config(root).order;
    const next = order[order.indexOf(tier) + 1];
    if (!next) {
      console.log(`stop: ${kind} failed on ${tier}. Split the ticket smaller or ask the owner.`);
      logEvents([{ source: "routing", kind, detail: `${tier}->none ${why}` }]);
      process.exit(2);
    }
    logEvents([{ source: "routing", kind, detail: `${tier}->${next} ${why}` }]);
    console.log(`${next} ${model(root, next, tool)}`);
  } else {
    console.error('usage: route.mjs pick <kind> | escalate <kind> <tier> "<what failed>" [--tool claude]');
    process.exit(1);
  }
}
