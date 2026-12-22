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

export default defineConfig({
  site: "https://stimulus-snippets.dev",
  integrations: [sitemap()],
  server: { port: 3130 },
  markdown: {
    processor: satteri({ mdastPlugins: [rewriteControllerLinks] }),
    shikiConfig: {
      themes: {
        light: "github-light-high-contrast",
        dark: "github-dark-high-contrast",
      },
    },
  },
});
