// Import Node.js Dependencies
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import {
  after,
  before,
  describe,
  it
} from "node:test";
import { fileURLToPath } from "node:url";

// Import Third-party Dependencies
import { build } from "rolldown";
import {
  chromium,
  type Browser,
  type Page
} from "@playwright/test";

// Import Internal Dependencies
import type {
  ProbeOptions,
  ProbeResult
} from "./fixtures/postProcessing.ts";

// CONSTANTS
const kForceWebGL = process.env.ENGINE_TEST_WEBGPU !== "1";

const kLeftHalf = { x: 0, y: 0, width: 0.5, height: 1 };
const kRightHalf = { x: 0.5, y: 0, width: 0.5, height: 1 };
const kTopRight = { x: 0.5, y: 0.5, width: 0.5, height: 0.5 };
const kProbes: [string, Omit<ProbeOptions, "forceWebGL">, Partial<Record<keyof ProbeResult, string>>][] = [
  ["the pipeline output on the canvas", {}, { left: "red", right: "red" }],
  [
    "an overlay inside its own viewport over the pipeline output",
    { overlay: true },
    { left: "red", right: "green" }
  ],
  [
    "the pipeline output inside the camera viewport",
    { viewport: kLeftHalf },
    { left: "red", right: "cleared" }
  ],
  [
    "both halves of a split screen",
    { direct: true, viewport: kLeftHalf, second: { viewport: kRightHalf } },
    { left: "red", right: "green" }
  ],
  [
    "a minimap in the top right corner over the main camera",
    { direct: true, second: { viewport: kTopRight } },
    { left: "red", right: "red", topRight: "green" }
  ],
  [
    "an overlay camera over a scene with a background",
    { direct: true, second: { overlay: true } },
    { left: "red", right: "green" }
  ]
];

function nameColor(
  [red, green, blue]: number[]
): string {
  if (red > 150 && green < 60 && blue < 60) {
    return "red";
  }
  if (green > 150 && red < 60 && blue < 60) {
    return "green";
  }

  return Math.max(red, green, blue) < 30 ? "cleared" : `${red} ${green} ${blue}`;
}

describe("cameras on the GPU", { timeout: 120_000 }, () => {
  let browser: Browser | undefined;
  let page: Page;
  const errors: string[] = [];
  const server = createServer();

  before(async() => {
    const bundle = await build({
      input: fileURLToPath(new URL("./fixtures/postProcessing.ts", import.meta.url)),
      platform: "browser",
      write: false,
      output: {
        codeSplitting: false
      }
    });
    server.on("request", (request, response) => {
      response.setHeader("Content-Type", request.url === "/probe.js" ?
        "text/javascript" : "text/html");
      response.end(request.url === "/probe.js" ? bundle.output[0].code :
        "<!doctype html><title>Post-processing regression</title>");
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");

    browser = await chromium.launch({
      channel: process.env.ENGINE_TEST_BROWSER ?? "chrome",
      headless: true,
      args: ["--enable-unsafe-swiftshader", "--enable-unsafe-webgpu"]
    });
    page = await browser.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(message.text());
      }
    });
    await page.goto(`http://127.0.0.1:${address.port}`);
  });

  after(async() => {
    await browser?.close();
    server.close();
    await once(server, "close");
  });

  function probe(
    options: Omit<ProbeOptions, "forceWebGL">
  ): Promise<ProbeResult> {
    return page.evaluate(async(probeOptions) => {
      const modulePath = "/probe.js";
      const fixture: typeof import("./fixtures/postProcessing.ts") =
        await import(modulePath);

      return fixture.probe(probeOptions);
    }, { ...options, forceWebGL: kForceWebGL });
  }

  for (const [name, options, expected] of kProbes) {
    it(`should draw ${name}`, async() => {
      const pixels = await probe(options);
      const colors = Object.keys(expected).map(
        (side) => [side, nameColor(pixels[side as keyof ProbeResult])]
      );

      assert.deepEqual(Object.fromEntries(colors), expected);
      assert.deepEqual(errors, []);
    });
  }
});
