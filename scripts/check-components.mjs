#!/usr/bin/env node
// Checks every component against CONTRIBUTING.md's "Adding a component" list,
// so the pre-commit hook and CI catch what reviews used to.
// Usage: node scripts/check-components.mjs [repo-root]
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readmeCategories } from "./readme-categories.mjs";

const README_SECTIONS = ["Usage", "HTML", "API", "Accessibility"];

export function checkComponents(root) {
  const problems = [];
  const componentsDir = join(root, "components");
  const names = readdirSync(componentsDir).filter((name) =>
    statSync(join(componentsDir, name)).isDirectory(),
  );
  const rootReadme = readFileSync(join(root, "README.md"), "utf8");

  for (const name of names) {
    const dir = join(componentsDir, name);
    const base = name.replaceAll("-", "_");
    const files = {
      controller: join(dir, `${base}_controller.js`),
      test: join(dir, `${base}_controller.test.js`),
      readme: join(dir, "README.md"),
    };
    const fail = (message) => problems.push(`${name}: ${message}`);

    for (const [kind, path] of Object.entries(files)) {
      if (!existsSync(path))
        fail(`missing ${kind} file ${path.slice(root.length + 1)}`);
    }

    if (existsSync(files.readme)) {
      // Code fences may show headings or TODOs as examples; don't count them.
      const readme = readFileSync(files.readme, "utf8").replace(
        /^```[\s\S]*?^```/gm,
        "",
      );
      if (!/^# \S/.test(readme))
        fail("README.md must start with a `# Title` heading");

      const intro = readme
        .split("\n## ")[0]
        .split("\n")
        .slice(1)
        .join("\n")
        .trim();
      if (!intro)
        fail("README.md needs a one-sentence description under the title");

      const headings = [...readme.matchAll(/^## (.+)$/gm)].map((m) =>
        m.at(1).trim(),
      );
      const found = README_SECTIONS.map((section) => headings.indexOf(section));
      README_SECTIONS.forEach((section, i) => {
        if (found[i] === -1)
          fail(`README.md is missing a \`## ${section}\` section`);
      });
      const present = found.filter((index) => index !== -1);
      if (present.some((index, i) => i > 0 && index < present[i - 1])) {
        fail(
          `README.md sections must be in order: ${README_SECTIONS.join(", ")}`,
        );
      }
      if (/\bTODO\b/.test(readme))
        fail("README.md still has a TODO placeholder");
    }

    if (existsSync(files.test)) {
      const test = readFileSync(files.test, "utf8");
      if (!/describe\(\s*["']accessibility["']/.test(test)) {
        fail('test file needs a `describe("accessibility", ...)` block');
      }
      if (!test.includes("getA11yViolations(")) {
        fail("accessibility block must call getA11yViolations()");
      }
    }

    const row = rootReadme
      .split("\n")
      .find((line) => line.startsWith(`| [${name}](components/${name}/)`));
    if (!row) fail("no row in the root README.md Components table");
    else if (/\bTODO\b/.test(row))
      fail("root README.md table row still has a TODO description");
  }

  for (const [, name] of rootReadme.matchAll(
    /^\| \[[^\]]+\]\(components\/([^/)]+)\/\)/gm,
  )) {
    if (!names.includes(name)) {
      problems.push(
        `${name}: root README.md lists it, but components/${name}/ doesn't exist`,
      );
    }
  }

  const categories = readmeCategories(rootReadme);
  if (!categories.length) {
    problems.push(
      "root README.md has no `## Components` section with `### Category` tables",
    );
  }
  const categorized = categories.flatMap(({ slugs }) => slugs);
  for (const name of names) {
    const count = categorized.filter((slug) => slug === name).length;
    // A component with no row at all is already reported above.
    const hasRow = rootReadme.includes(`| [${name}](components/${name}/)`);
    if (categories.length && hasRow && count === 0)
      problems.push(
        `${name}: no row in a category of the root README.md Components section`,
      );
    if (count > 1)
      problems.push(`${name}: listed in more than one README.md category`);
  }
  for (const { name, slugs } of categories) {
    if (/\bTODO\b/.test(name)) {
      problems.push(
        `root README.md category "${name}": move its rows under a real category`,
      );
    } else if (!name) {
      for (const slug of slugs)
        problems.push(
          `${slug}: root README.md row must sit under a \`### Category\` heading`,
        );
    } else if (!slugs.length) {
      problems.push(`root README.md category "${name}" has no components`);
    }
  }

  return { names, problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(
    process.argv[2] ?? join(fileURLToPath(import.meta.url), "../.."),
  );
  const { names, problems } = checkComponents(root);
  if (problems.length) {
    console.error(`check-components: ${problems.length} problem(s)\n`);
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error("\nSee CONTRIBUTING.md for what each component needs.");
    process.exit(1);
  }
  console.log(`check-components: ${names.length} components OK`);
}
