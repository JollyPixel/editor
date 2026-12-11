// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetId } from "@jolly-pixel/asset";

// Import Internal Dependencies
import { Placement } from "#src/boot/Placement.ts";
import { readDebugLogger } from "#src/debug/readDebugLogger.ts";
import { EditorLaunch } from "#src/launch/EditorLaunch.ts";
import { PageState } from "#src/mount/PageState.ts";
import { shellChannel } from "../helpers/shell.ts";
import { resetStandalonePage } from "../helpers/standalone.ts";

// CONSTANTS
const kShell = shellChannel();
const kReleases: Array<() => void> = [];

function place(
  launch: EditorLaunch
): Placement {
  const placement = new Placement(launch, {
    page: new PageState(),
    logger: readDebugLogger()
  });
  kReleases.push(() => placement.dispose());

  return placement;
}

function leaveAll(): void {
  for (const release of kReleases.splice(0).reverse()) {
    release();
  }
  resetStandalonePage();
}

describe("Placement window frame", () => {
  afterEach(leaveAll);

  test("draws a title bar named after the page in its own window only, until left", () => {
    document.title = "Scene Editor";
    function titleBar(): string | null {
      return document.querySelector("jolly-title-bar")?.textContent ?? null;
    }

    const framed = place(new EditorLaunch(new AssetId("map"), kShell));
    const standalone = place(new EditorLaunch(new AssetId("map")));
    assert.equal(titleBar(), null);

    const windowed = place(new EditorLaunch(
      new AssetId("map"),
      shellChannel({ framed: false })
    ));
    assert.equal(titleBar(), "Scene Editor");

    windowed.dispose();
    framed.dispose();
    standalone.dispose();
    assert.equal(titleBar(), null);
  });

  test("sets the edge insets to 0px inside a studio frame only, until left", () => {
    function edges(): string[] {
      const style = getComputedStyle(document.documentElement);

      return ["--jolly-edge-top", "--jolly-edge-start", "--jolly-edge-end"]
        .map((name) => style.getPropertyValue(name).trim());
    }

    const windowed = place(new EditorLaunch(
      new AssetId("map"),
      shellChannel({ framed: false })
    ));
    const standalone = place(new EditorLaunch(new AssetId("map")));
    assert.deepEqual(edges(), ["", "", ""]);

    const framed = place(new EditorLaunch(new AssetId("map"), kShell));
    assert.deepEqual(edges(), ["0px", "0px", "0px"]);

    framed.dispose();
    windowed.dispose();
    standalone.dispose();
    assert.deepEqual(edges(), ["", "", ""]);
  });
});
