// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";

// Import Third-party Dependencies
import { defineConfig } from "vitepress";
import { withMermaid } from "vitepress-plugin-mermaid";

// Import Internal Dependencies
import {
  CONTENT_DIR,
  DOCUMENTED_PACKAGES,
  IGNORED_FILES,
  PACKAGE_GROUPS
} from "./packages.mts";
import { sidebarForPackage } from "./sidebar.mts";
import { writeLlmsFiles } from "./llms.mts";

// CONSTANTS
const kBase = "/";
const kLegalDir = new URL("../legal/", import.meta.url);
const kFavicon = new URL("../favicon.svg", import.meta.url);
const kDocumentedDirs = new Set(DOCUMENTED_PACKAGES.map(({ dir }) => dir));
const kUndocumentedDirs = fs.readdirSync(CONTENT_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !kDocumentedDirs.has(entry.name))
  .map((entry) => entry.name);

export default withMermaid(defineConfig({
  title: "JollyPixel",
  description: "The collaborative 3D HTML5 game maker",
  srcDir: CONTENT_DIR,
  buildEnd(siteConfig) {
    writeLlmsFiles(siteConfig.outDir, siteConfig.site);
    fs.cpSync(kLegalDir, path.join(siteConfig.outDir, "legal"), { recursive: true });
    fs.cpSync(kFavicon, path.join(siteConfig.outDir, "favicon.svg"));
  },
  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: `${kBase}favicon.svg` }]
  ],
  base: kBase,
  srcExclude: [
    "**/public/**",
    "**/node_modules/**",
    "**/examples/**",
    ...IGNORED_FILES.map((name) => `**/${name}`),
    ...kUndocumentedDirs.map((dir) => `${dir}/**`)
  ],
  themeConfig: {
    nav: PACKAGE_GROUPS.map((group) => ({
      text: group.text,
      items: group.packages.map(({ dir, text }) => ({
        text,
        link: `/${dir}/README`,
        activeMatch: `^/${dir}/`
      }))
    })),
    search: {
      provider: "local"
    },
    sidebar: Object.fromEntries(
      DOCUMENTED_PACKAGES.map(({ dir }) => [
        `/${dir}/`,
        [{ items: sidebarForPackage(dir).items }]
      ])
    ),
    socialLinks: [
      { icon: "github", link: "https://github.com/JollyPixel/editor" }
    ],
    footer: {
      message: `<a href="${kBase}legal/cgu.html" target="_self">Terms of use</a> · ` +
        `<a href="${kBase}legal/rgpd.html" target="_self">Privacy policy</a>`
    }
  },
  ignoreDeadLinks: [
    /(CONTRIBUTING|LICENSE|NOTICE)$/,
    /^http:\/\/localhost/,
    /(^|\/)bench(\/|$)/,
    /(^|\/)editors\//
  ],
  vite: {
    resolve: {
      preserveSymlinks: true
    },
    optimizeDeps: {
      entries: [],
      include: ["mermaid", "fastdom"]
    }
  }
}));
