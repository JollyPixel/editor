// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";

// Import Internal Dependencies
import { PACKAGE_GROUPS } from "./packages.mts";
import { sidebarForPackage } from "./sidebar.mts";

// CONSTANTS
const kSiteOrigin = "https://jollypixel.github.io";

export interface LlmsSite {
  title: string;
  description: string;
  base: string;
}

export function writeLlmsFiles(
  outDir: string,
  site: LlmsSite
): void {
  const header = [`# ${site.title}`, "", `> ${site.description}`, ""];
  const index = [...header];
  const full = [...header];
  for (const group of PACKAGE_GROUPS) {
    index.push(`## ${group.text}`, "");
    for (const { dir, text } of group.packages) {
      for (const page of sidebarForPackage(dir).pages) {
        const url = `${kSiteOrigin}${site.base}${page.route}.html`;
        index.push(`- [${text}: ${page.title}](${url})`);
        full.push(
          "---",
          "",
          `Source: ${url}`,
          "",
          fs.readFileSync(page.file, "utf8").trim(),
          ""
        );
      }
    }
    index.push("");
  }

  fs.writeFileSync(path.join(outDir, "llms.txt"), index.join("\n"));
  fs.writeFileSync(path.join(outDir, "llms-full.txt"), full.join("\n"));
}
