// Import Node.js Dependencies
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

// Import Third-party Dependencies
import { build } from "rolldown";
import {
  chromium,
  type ConsoleMessage
} from "@playwright/test";

// CONSTANTS
const kProbeScript = "/probe.js";

export interface ProbeOptions {
  forceWebGL: boolean;
}

export type Probe<TOptions, TFrame> = (
  options: Omit<TOptions, keyof ProbeOptions>
) => Promise<TFrame>;

function reportsErrorsAndWarnings(
  message: ConsoleMessage
): boolean {
  return message.type() === "error" || message.type() === "warning";
}

export async function withProbe<TOptions extends ProbeOptions, TFrame>(
  fixture: URL,
  run: (render: Probe<TOptions, TFrame>) => Promise<void>,
  reportsConsole = reportsErrorsAndWarnings
): Promise<void> {
  const bundle = await build({
    input: fileURLToPath(fixture),
    platform: "browser",
    write: false,
    output: {
      codeSplitting: false
    }
  });
  await using server = createServer((request, response) => {
    const isScript = request.url === kProbeScript;
    response.setHeader("Content-Type", isScript ? "text/javascript" : "text/html");
    response.end(isScript ? bundle.output[0].code : "<!doctype html><title>GPU probe</title>");
  });
  const { promise, resolve } = Promise.withResolvers<void>();
  server.listen(0, "127.0.0.1", resolve);
  await promise;
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  await using browser = await chromium.launch({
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

  await run(async(options) => {
    const frame = await page.evaluate(async([script, probeOptions]) => {
      const { renderProbe } = await import(script);

      return renderProbe(probeOptions);
    }, [
      kProbeScript,
      { ...options, forceWebGL: process.env.VOXEL_TEST_WEBGPU !== "1" }
    ] as const);
    assert.deepEqual(errors, []);

    return frame;
  });
}
