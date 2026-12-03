// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetRecord } from "@jolly-pixel/asset";
import { Loading } from "@jolly-pixel/ui/elements/loading";

// Import Internal Dependencies
import { RuntimeLoadingScreen } from "../../src/startup/RuntimeLoadingScreen.ts";

describe("RuntimeLoadingScreen", () => {
  test("mounts one loading component and hides the canvas", () => {
    const canvas = document.createElement("canvas");
    const container = document.createElement("div");

    RuntimeLoadingScreen.mount(
      canvas,
      container,
      0
    );

    assert.strictEqual(canvas.style.opacity, "0");
    assert.strictEqual(canvas.style.transition, "opacity 0.5s ease-in");
    assert.ok(container.firstElementChild instanceof Loading);
  });

  test("reuses a loading component already mounted in the container", () => {
    const canvas = document.createElement("canvas");
    const container = document.createElement("div");
    const loading = document.createElement("jolly-loading");
    container.appendChild(loading);

    const screen = RuntimeLoadingScreen.mount(
      canvas,
      container,
      0
    );
    screen.progress({ completed: 2, total: 5 }, null);
    screen.error(new Error("load failed"));

    assert.strictEqual(container.childElementCount, 1);
    assert.ok(loading instanceof Loading);
    assert.strictEqual(loading.progress, 2);
    assert.strictEqual(loading.maxProgress, 5);
    assert.strictEqual(loading.errorMessage, "load failed");
  });

  test("forwards asset progress with the decoded file name as display state", () => {
    const canvas = document.createElement("canvas");
    const container = document.createElement("div");
    const screen = RuntimeLoadingScreen.mount(
      canvas,
      container,
      0
    );
    const loading = container.querySelector("jolly-loading");
    assert.ok(loading instanceof Loading);

    screen.progress(
      {
        completed: 3,
        total: 7
      },
      AssetRecord.parse({
        id: "texture:world",
        kind: "texture",
        path: "http://localhost:5173/api/game/builds/world/f00d/World%20Atlas.png"
      })
    );

    assert.strictEqual(loading.assetName, "World Atlas.png");
    assert.strictEqual(loading.progress, 3);
    assert.strictEqual(loading.maxProgress, 7);
  });

  test("shows a file name that is not percent-encoded as written", () => {
    const canvas = document.createElement("canvas");
    const container = document.createElement("div");
    const screen = RuntimeLoadingScreen.mount(
      canvas,
      container,
      0
    );
    const loading = container.querySelector("jolly-loading");
    assert.ok(loading instanceof Loading);

    screen.progress(
      {
        completed: 0,
        total: 1
      },
      AssetRecord.parse({
        id: "texture:sale",
        kind: "texture",
        path: "textures/100%.png"
      })
    );

    assert.strictEqual(loading.assetName, "100%.png");
  });

  test("shows the cause stack for a fatal error", () => {
    const canvas = document.createElement("canvas");
    const container = document.createElement("div");
    const screen = RuntimeLoadingScreen.mount(
      canvas,
      container,
      0
    );
    const loading = container.querySelector("jolly-loading");
    assert.ok(loading instanceof Loading);
    const cause = new Error("decoder failed");

    screen.error(new Error("load failed", { cause }));

    assert.strictEqual(loading.errorMessage, "load failed");
    assert.strictEqual(loading.errorStack, cause.stack);
  });

  test("reads compiling shaders, then fills progress and reveals the canvas", async(t) => {
    t.mock.method(window, "setTimeout", (handler: TimerHandler) => {
      if (typeof handler === "function") {
        handler();
      }

      return 0;
    });
    const canvas = document.createElement("canvas");
    const container = document.createElement("div");
    document.body.appendChild(container);
    t.after(() => container.remove());
    const screen = RuntimeLoadingScreen.mount(
      canvas,
      container,
      0
    );
    const loading = container.querySelector("jolly-loading");
    assert.ok(loading instanceof Loading);

    screen.progress({ completed: 0, total: 0 }, null);
    const completion = screen.complete(() => Promise.resolve());

    assert.strictEqual(loading.assetName, "Compiling shaders...");
    assert.strictEqual(canvas.style.opacity, "0");

    await completion;

    assert.strictEqual(loading.progress, 1);
    assert.strictEqual(loading.maxProgress, 1);
    assert.strictEqual(loading.progressPercentage, 100);
    assert.strictEqual(canvas.style.opacity, "1");
    assert.strictEqual(loading.isConnected, false);
  });
});
