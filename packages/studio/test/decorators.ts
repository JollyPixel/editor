// Import Node.js Dependencies
import fs from "node:fs";
import {
  createRequire,
  registerHooks
} from "node:module";
import { fileURLToPath } from "node:url";

// CONSTANTS
const kSources = new URL("../src/", import.meta.url).href;
const kDecorator = /^\s*@\w+\(/m;
const kRequire = createRequire(import.meta.url);

registerHooks({
  load(
    url,
    context,
    nextLoad
  ) {
    if (!url.startsWith(kSources) || !url.endsWith(".ts")) {
      return nextLoad(url, context);
    }

    const fileName = fileURLToPath(url);
    const source = fs.readFileSync(fileName, "utf8");
    if (!kDecorator.test(source)) {
      return nextLoad(url, context);
    }

    const ts: typeof import("typescript") = kRequire("typescript");
    const { outputText } = ts.transpileModule(source, {
      fileName,
      compilerOptions: {
        target: ts.ScriptTarget.ESNext,
        module: ts.ModuleKind.ESNext,
        experimentalDecorators: true,
        useDefineForClassFields: false,
        verbatimModuleSyntax: true,
        inlineSourceMap: true
      }
    });

    return {
      format: "module",
      source: outputText,
      shortCircuit: true
    };
  }
});
