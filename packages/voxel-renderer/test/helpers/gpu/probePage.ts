// Import Node.js Dependencies
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

// Import Third-party Dependencies
import { build } from "esbuild";
import {
  chromium,
  type Browser,
  type ConsoleMessage,
  type Page
} from "@playwright/test";

// CONSTANTS
export const FORCE_WEBGL = process.env.VOXEL_TEST_WEBGPU !== "1";
const kProbeScript = "/probe.js";

export interface ProbePage {
  page: Page;
  errors: string[];
  close(): Promise<void>;
}

export interface ProbePageOptions {
  reportsConsole?: (message: ConsoleMessage) => boolean;
}

function reportsErrorsAndWarnings(
  message: ConsoleMessage
): boolean {
  return message.type() === "error" || message.type() === "warning";
}

export async function openProbePage(
  fixture: URL,
  options: ProbePageOptions = {}
): Promise<ProbePage> {
  const { reportsConsole = reportsErrorsAndWarnings } = options;
  const bundle = await build({
    entryPoints: [fileURLToPath(fixture)],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser"
  });
  const script = bundle.outputFiles[0].text;
  const server = createServer((request, response) => {
    const isScript = request.url === kProbeScript;
    response.setHeader("Content-Type", isScript ? "text/javascript" : "text/html");
    response.end(isScript ? script : "<!doctype html><title>GPU probe</title>");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");

  let browser: Browser | undefined;
  async function close(): Promise<void> {
    await browser?.close();
    server.close();
    await once(server, "close");
  }

  try {
    browser = await chromium.launch({
      channel: process.env.VOXEL_TEST_BROWSER ?? "chrome",
      headless: true,
      args: ["--enable-unsafe-swiftshader", "--enable-unsafe-webgpu"]
    });
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (reportsConsole(message)) {
        errors.push(message.text());
      }
    });
    await page.goto(`http://127.0.0.1:${address.port}`);

    return {
      page,
      errors,
      close
    };
  }
  catch (error) {
    await close();
    throw error;
  }
}
