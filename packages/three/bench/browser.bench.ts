// Import Node.js Dependencies
import { parseArgs } from "node:util";

// Import Third-party Dependencies
import {
  createReport,
  createReporter
} from "@jolly-pixel/bench";
import {
  chromium,
  type Browser
} from "@playwright/test";
import { createServer } from "vite";

// Import Internal Dependencies
import type { ComponentRow } from "./browser/entry.ts";

const { values } = parseArgs({
  options: {
    task: { type: "string", default: "" },
    samples: { type: "string", default: "10" },
    json: { type: "boolean", default: false }
  }
});
const samples = Number(values.samples);
if (!Number.isInteger(samples) || samples < 1) {
  throw new RangeError(`--samples expects a positive integer, got "${values.samples}"`);
}

const server = await createServer({
  root: import.meta.dirname,
  configFile: false,
  logLevel: "error",
  server: {
    host: "127.0.0.1",
    port: 0,
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp"
    }
  }
});

let browser: Browser | undefined;
try {
  await server.listen();
  const address = server.httpServer?.address();
  if (
    address === null ||
    address === undefined ||
    typeof address === "string"
  ) {
    throw new Error("The browser benchmark server did not start");
  }

  browser = await chromium.launch({
    headless: true,
    channel: "chromium",
    args: [
      "--enable-unsafe-webgpu",
      "--ignore-gpu-blocklist",
      "--disable-dawn-features=timestamp_quantization"
    ]
  });
  const page = await browser.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") {
      console.error(message.text());
    }
  });
  page.on("pageerror", (error) => console.error(error));
  await page.goto(`http://127.0.0.1:${address.port}/browser/index.html`);
  await page.waitForFunction(() => window.measureComponent !== undefined);

  const names = await page.evaluate(() => window.componentNames);
  const results: ComponentRow[] = [];
  const tasks = names.filter((task) => task.includes(values.task));
  if (tasks.length === 0) {
    throw new RangeError(`No component matches "${values.task}"`);
  }
  await page.evaluate((task) => window.measureComponent(task, 1), tasks[0]);
  for (const name of tasks) {
    results.push(await page.evaluate(
      ([task, count]) => window.measureComponent(task, count),
      [name, samples] as const
    ));
  }

  createReporter(values.json ? "json" : "table").print(createReport({
    suite: "three / cost added per component",
    runtime: { userAgent: await page.evaluate(() => navigator.userAgent) },
    results
  }));
}
finally {
  await browser?.close();
  await server.close();
}
