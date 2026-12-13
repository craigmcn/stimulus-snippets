#!/usr/bin/env node
// Scaffolds components/<name>/ (controller, test with the accessibility block,
// README) and adds a root README table row. The README and row start with TODO
// markers, which check-components rejects until they're filled in.
// Usage: node scripts/new-component.mjs <kebab-name> [repo-root]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function newComponent(name, root) {
  if (!name) throw new Error("usage: yarn new:component <kebab-name>");
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name ?? "")) {
    throw new Error(`"${name}" isn't a kebab-case name, e.g. "save-shortcut"`);
  }
  const dir = join(root, "components", name);
  if (existsSync(dir)) throw new Error(`components/${name}/ already exists`);

  const base = name.replaceAll("-", "_");
  const words = name.split("-");
  const title = words.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
  const className =
    words.map((w) => w[0].toUpperCase() + w.slice(1)).join("") + "Controller";
  const example = `<div data-controller="${name}">\n  <p>Example content</p>\n</div>`;

  // Add the row first: if the table can't be found, no half-made folder is left.
  addTableRow(root, name);
  mkdirSync(dir);
  writeFileSync(join(dir, `${base}_controller.js`), controller());
  writeFileSync(
    join(dir, `${base}_controller.test.js`),
    test(name, base, className, example),
  );
  writeFileSync(
    join(dir, "README.md"),
    readme(name, base, title, className, example),
  );

  return [
    `components/${name}/${base}_controller.js`,
    `components/${name}/${base}_controller.test.js`,
    `components/${name}/README.md`,
    "README.md (Components table row)",
  ];
}

function controller() {
  return `import { Controller } from "@hotwired/stimulus";

export default class extends Controller {
  connect() {}
}
`;
}

function test(name, base, className, example) {
  const indented = example.replaceAll("\n", "\n          ");
  return `import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Application } from "@hotwired/stimulus";
import ${className} from "./${base}_controller";
import { getA11yViolations } from "../../test/axe";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("${className}", () => {
  let application;

  beforeEach(() => {
    application = Application.start();
    application.register("${name}", ${className});
  });

  // If the controller adds window/document listeners, clear the DOM and await
  // tick() before application.stop(), or disconnect() never runs.
  afterEach(() => {
    application.stop();
    document.body.innerHTML = "";
  });

  async function setup(html) {
    document.body.innerHTML = html;
    await tick();
  }

  it("connects", async () => {
    await setup(\`<div id="el" data-controller="${name}"></div>\`);
    const el = document.getElementById("el");
    expect(
      application.getControllerForElementAndIdentifier(el, "${name}"),
    ).not.toBeNull();
  });

  describe("accessibility", () => {
    // Keep the fixture inside the wrapper identical to the README's HTML example.
    it("has no detectable accessibility violations using the documented usage example", async () => {
      await setup(\`
        <div id="example">
          ${indented}
        </div>
      \`);
      const violations = await getA11yViolations(
        document.getElementById("example"),
      );
      expect(violations).toEqual([]);
    });
  });
});
`;
}

function readme(name, base, title, className, example) {
  return `# ${title}

TODO: one sentence on what it does, not how.

## Usage

Copy [\`${base}_controller.js\`](./${base}_controller.js) to \`app/javascript/controllers/\` and register it:

\`\`\`js
// app/javascript/controllers/index.js
import ${className} from "./${base}_controller";
application.register("${name}", ${className});
\`\`\`

## HTML

\`\`\`html
${example}
\`\`\`

## API

### Targets

| Target | Description |
| ------ | ----------- |
| TODO   | TODO        |

### Values

| Value | Type | Default | Description |
| ----- | ---- | ------- | ----------- |
| TODO  | TODO | TODO    | TODO        |

### Actions

| Action | Description |
| ------ | ----------- |
| TODO   | TODO        |

## Accessibility

- TODO: ARIA roles, keyboard behavior, screen reader considerations.
`;
}

function addTableRow(root, name) {
  const path = join(root, "README.md");
  const lines = readFileSync(path, "utf8").split("\n");
  const last = lines.findLastIndex(
    (line) => line.startsWith("| [") && line.includes("](components/"),
  );
  if (last === -1)
    throw new Error("couldn't find the Components table in README.md");
  // Its own TODO category makes check-components fail until the row is moved.
  lines.splice(
    last + 1,
    0,
    "",
    "### TODO: category",
    "",
    "| Component | Description |",
    "| --- | --- |",
    `| [${name}](components/${name}/) | TODO: short description |`,
  );
  writeFileSync(path, lines.join("\n"));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [name, rootArg] = process.argv.slice(2);
  const root = resolve(
    rootArg ?? join(fileURLToPath(import.meta.url), "../.."),
  );
  try {
    const created = newComponent(name, root);
    // Line wrapping depends on the name's length, so let Prettier settle it
    // rather than hand-wrapping the templates.
    const prettier = join(root, "node_modules/.bin/prettier");
    if (existsSync(prettier)) {
      execFileSync(
        prettier,
        ["--write", "--log-level", "warn", `components/${name}`, "README.md"],
        { cwd: root, stdio: "inherit" },
      );
    }
    console.log(`Created:\n${created.map((f) => `  ${f}`).join("\n")}`);
    console.log(
      "\nNext: write failing tests, implement, then replace every TODO." +
        "\nMove its README row out of `### TODO: category` into the right category table." +
        "\n`yarn check:components` fails until the TODOs are gone.",
    );
  } catch (error) {
    console.error(`new-component: ${error.message}`);
    process.exit(1);
  }
}
