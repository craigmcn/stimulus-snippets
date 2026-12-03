#!/usr/bin/env node
// Runs every check CI runs and reports pass/fail for each, so "done" has one
// meaning. Keeps going after a failure, so one run shows everything to fix.
// The docs build only runs when its inputs changed vs main (or with --docs).
// Usage: node scripts/verify.mjs [--docs]
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(import.meta.url), "../..");

function git(...args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return result.status === 0 ? result.stdout : "";
}

// What the Astro build reads: its own source plus every component README.
const DOCS_INPUTS =
  /^docs\/(src|public)\/|^docs\/[^/]+\.(mjs|json)$|^components\/[^/]+\/README\.md$/;

function docsChanged() {
  const base = git("merge-base", "HEAD", "main").trim();
  const committed = base ? git("diff", "--name-only", base, "HEAD") : "";
  // Porcelain lines are "XY path"; untracked and unstaged files count too.
  const working = git("status", "--porcelain", "--untracked-files=all")
    .split("\n")
    .map((line) => line.slice(3));
  return [...committed.split("\n"), ...working].some((file) =>
    DOCS_INPUTS.test(file),
  );
}

const checks = [
  ["format", "yarn", ["format:check"]],
  ["lint", "yarn", ["lint"]],
  ["components", "yarn", ["check:components"]],
  ["tests", "yarn", ["test:run"]],
];

if (process.argv.includes("--docs") || docsChanged()) {
  checks.push(["docs build", "npm", ["run", "build"], join(root, "docs")]);
}

const results = [];
for (const [label, command, args, cwd = root] of checks) {
  if (cwd !== root && !existsSync(join(cwd, "node_modules"))) {
    results.push([
      label,
      "SKIP",
      "no docs/node_modules: run `npm ci` in docs/",
    ]);
    continue;
  }
  process.stdout.write(`\n── ${label}: ${command} ${args.join(" ")}\n`);
  const { status } = spawnSync(command, args, { cwd, stdio: "inherit" });
  results.push([label, status === 0 ? "PASS" : "FAIL", ""]);
}

console.log("\nverify:");
for (const [label, outcome, note] of results) {
  console.log(`  ${outcome}  ${label}${note ? ` (${note})` : ""}`);
}
const failed = results.some(([, outcome]) => outcome !== "PASS");
console.log(failed ? "\nverify: NOT done" : "\nverify: all checks passed");
process.exit(failed ? 1 : 0);
