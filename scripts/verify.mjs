#!/usr/bin/env node
// Runs every check that can fail CI and reports pass/fail for each, so "done"
// has one meaning. Keeps going after a failure, to show everything to fix.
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

// What the Astro build reads (its source, every README and controller, the
// category parser), its output check, and the Node version CI builds it with.
const DOCS_INPUTS =
  /^docs\/(src|public)\/|^docs\/[^/]+\.(mjs|json)$|^(components\/[^/]+\/)?README\.md$|^components\/[^/]+\/[^/]+_controller\.js$|^scripts\/(readme-categories|check-docs-build|clear-stale-docs-cache)\.mjs$|^\.node-version$/;

// Files changed vs main: committed, staged, unstaged and untracked. -z keeps
// paths unquoted, and --no-renames lists both sides of a rename.
function changedFiles() {
  const base = ["main", "origin/main"]
    .map((ref) => git("merge-base", "HEAD", ref).trim())
    .find(Boolean);
  if (!base) return null;
  return [
    git("diff", "--name-only", "--no-renames", "-z", base),
    git("diff", "--name-only", "--no-renames", "-z", "--cached", base),
    git("ls-files", "--others", "--exclude-standard", "-z"),
  ]
    .join("\0")
    .split("\0");
}

const checks = [
  ["format", "yarn", ["format:check"]],
  ["lint", "yarn", ["lint"]],
  ["components", "yarn", ["check:components"]],
  ["tests", "yarn", ["test:run"]],
  ["hooks", "yarn", ["test:hooks"]],
];

const changed = changedFiles();
let docsNotNeeded = false;
const docsChecks = [
  ["docs build", "npm", ["run", "build"], join(root, "docs")],
  ["docs check", "npm", ["run", "check"], join(root, "docs")],
];
if (process.argv.includes("--docs")) {
  checks.push(...docsChecks);
} else if (changed === null) {
  // Without a base to compare against, building is the safe choice.
  console.log("verify: no main or origin/main to compare with; building docs");
  checks.push(...docsChecks);
} else if (changed.some((file) => DOCS_INPUTS.test(file))) {
  checks.push(...docsChecks);
} else {
  docsNotNeeded = true;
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
  const { status, error } = spawnSync(command, args, { cwd, stdio: "inherit" });
  results.push([label, status === 0 ? "PASS" : "FAIL", error?.message ?? ""]);
}

if (docsNotNeeded) {
  results.push(["docs build", "--", "no docs inputs changed; --docs to force"]);
}

console.log("\nverify:");
for (const [label, outcome, note] of results) {
  console.log(`  ${outcome.padEnd(4)}  ${label}${note ? ` (${note})` : ""}`);
}
const failed = results.some(
  ([, outcome]) => outcome === "FAIL" || outcome === "SKIP",
);
console.log(failed ? "\nverify: NOT done" : "\nverify: all checks passed");
process.exit(failed ? 1 : 0);
