import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { satteri } from "@astrojs/markdown-satteri";

// Controller links in component READMEs are relative ("./x_controller.js"),
// which only resolve on GitHub; point them at the file on GitHub instead.
const rewriteControllerLinks = {
  name: "rewrite-controller-links",
  link(node, ctx) {
    const match = node.url?.match(/^\.\/(.+_controller\.js)$/);
    if (!match) return;
    const filename = match[1];
    const slug = filename.replace("_controller.js", "").replace(/_/g, "-");
    ctx.setField(
      node,
      "url",
      `https://github.com/craigmcn/stimulus-snippets/blob/main/components/${slug}/${filename}`,
    );
  },
};

const markdown = satteri({ mdastPlugins: [rewriteControllerLinks] });

// Sätteri adds heading IDs after custom plugins run. Drop just the title's
// generated ID so Pagefind doesn't list the page as a section of itself and
// the /all section keeps its unique anchor. Leave lower headings linkable.
const docsMarkdown = {
  ...markdown,
  async createRenderer(options) {
    const renderer = await markdown.createRenderer(options);
    return {
      async render(...args) {
        const result = await renderer.render(...args);
        result.code = result.code.replace(/<h1 id="[^"]+">/, "<h1>");
        return result;
      },
    };
  },
};

export default defineConfig({
  site: "https://stimulus-snippets.dev",
  integrations: [sitemap()],
  server: { port: 3130 },
  markdown: {
    processor: docsMarkdown,
    shikiConfig: {
      themes: {
        light: "github-light-high-contrast",
        dark: "github-dark-high-contrast",
      },
    },
  },
});
