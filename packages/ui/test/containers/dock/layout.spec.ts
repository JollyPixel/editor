// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { LayoutSnapshot } from "../../../src/containers/dock/layout.ts";
import {
  DECLARED_LAYOUT,
  declaredLayout,
  panesByDock,
  reconcileSnapshot,
  storedLayout
} from "../../fixtures/dockLayout.ts";

function reconcile(
  stored: LayoutSnapshot | null
): LayoutSnapshot {
  return reconcileSnapshot(stored, DECLARED_LAYOUT);
}

describe("Containers.PaneLayout.reconcile placement", () => {
  test("falls back to the markup when nothing is stored", () => {
    const snapshot = reconcile(null);

    assert.deepEqual(panesByDock(snapshot), {
      left: ["hierarchy"],
      right: ["inspector", "layers"]
    });
    assert.deepEqual(snapshot.floating, {});
  });

  test("stored dock and order win over the declared ones", () => {
    assert.deepEqual(
      panesByDock(reconcile(storedLayout({
        left: ["hierarchy", "layers"],
        right: ["inspector"]
      }))),
      {
        left: ["hierarchy", "layers"],
        right: ["inspector"]
      }
    );
    assert.deepEqual(
      panesByDock(reconcile(storedLayout({ right: ["layers", "inspector"] }))).right,
      ["layers", "inspector"]
    );
  });

  test("keeps a pane the store left floating", () => {
    const layers = { x: 40, y: 60, width: 300, height: 200 };
    const snapshot = reconcile(storedLayout(
      { right: ["inspector"] },
      { floating: { layers } }
    ));

    assert.deepEqual(panesByDock(snapshot).right, ["inspector"]);
    assert.deepEqual(snapshot.floating.layers, layers);
  });

  test("places a pane the store never saw at its declared spot", () => {
    assert.deepEqual(
      panesByDock(reconcile(storedLayout({ right: ["layers"] }))).right,
      ["inspector", "layers"]
    );
  });

  test("drops docks and panes the markup no longer declares", () => {
    const snapshot = reconcile(storedLayout(
      {
        left: ["hierarchy", "removed"],
        bottom: ["inspector"]
      },
      {
        floating: { gone: { x: 0, y: 0 } },
        geometry: { gone: { width: 180 } },
        panes: { gone: { collapsed: true } }
      }
    ));

    assert.deepEqual(panesByDock(snapshot), {
      left: ["hierarchy"],
      right: ["inspector", "layers"]
    });
    assert.deepEqual(snapshot.floating, {});
    assert.deepEqual(snapshot.geometry, {});
    assert.deepEqual(snapshot.panes, {});
  });

  test("carries dock geometry and pane collapse across", () => {
    const stored = storedLayout(
      { left: ["hierarchy"] },
      { panes: { inspector: { collapsed: true } } }
    );
    Object.assign(stored.docks.left, {
      size: 320,
      collapsed: true
    });
    const { docks, panes } = reconcile(stored);

    assert.equal(docks.left.size, 320);
    assert.equal(docks.left.collapsed, true);
    assert.equal(docks.right.size, undefined);
    assert.equal(docks.right.collapsed, false);
    assert.deepEqual(panes, { inspector: { collapsed: true } });
  });

  test("never places one pane in two containers", () => {
    const snapshot = reconcile(storedLayout(
      {
        left: ["inspector"],
        right: ["inspector"]
      },
      { floating: { inspector: { x: 0, y: 0 } } }
    ));

    assert.deepEqual(panesByDock(snapshot), {
      left: ["hierarchy", "inspector"],
      right: ["layers"]
    });
    assert.deepEqual(snapshot.floating, {});
  });
});

describe("Containers.PaneLayout.reconcile geometry", () => {
  const declared = declaredLayout({ left: ["hierarchy"] }, {
    floating: [{ key: "assets", geometry: { x: 360, y: 140 } }]
  });
  declared.docks[0].size = 240;

  test("restores the declared geometry until one is stored", () => {
    const stored = reconcileSnapshot(null, declared);

    assert.equal(stored.docks.left.size, 240);
    assert.deepEqual(stored.floating.assets, { x: 360, y: 140 });

    stored.docks.left.size = 400;
    stored.floating.assets = { x: 12, y: 12 };
    const snapshot = reconcileSnapshot(stored, declared);

    assert.equal(snapshot.docks.left.size, 400);
    assert.deepEqual(snapshot.floating.assets, { x: 12, y: 12 });
  });

  test("remembers the geometry of a pane the store left docked", () => {
    const geometry = { assets: { width: 180, height: 120 } };
    const snapshot = reconcileSnapshot(
      storedLayout({ left: ["hierarchy", "assets"] }, { geometry }),
      declared
    );

    assert.deepEqual(snapshot.floating, {});
    assert.deepEqual(panesByDock(snapshot).left, ["hierarchy", "assets"]);
    assert.deepEqual(snapshot.geometry, geometry);
  });

  test("takes the geometry of a floating pane that has none remembered", () => {
    const assets = { x: 12, y: 12, width: 200, height: 160 };
    const snapshot = reconcileSnapshot(
      storedLayout({ left: ["hierarchy"] }, { floating: { assets } }),
      declared
    );

    assert.deepEqual(snapshot.geometry.assets, assets);
  });

  test("a reset forgets a geometry the markup never declared", () => {
    const docked = declaredLayout({ left: ["hierarchy", "assets"] });
    const geometry = { assets: { width: 180 } };
    const stored = storedLayout({ left: ["hierarchy", "assets"] }, { geometry });

    assert.deepEqual(reconcileSnapshot(stored, docked).geometry, geometry);
    assert.deepEqual(reconcileSnapshot(null, docked).geometry, {});
  });
});

describe("Containers.PaneLayout.reconcile locked panes", () => {
  const declared = {
    ...DECLARED_LAYOUT,
    locked: ["hierarchy"]
  };

  test("brings a locked pane the store moved or left floating back home", () => {
    const stored = [
      storedLayout(
        {
          left: [],
          right: ["inspector", "layers"]
        },
        { floating: { hierarchy: { x: 700, y: 600 } } }
      ),
      storedLayout({
        left: [],
        right: ["hierarchy", "inspector", "layers"]
      })
    ];
    for (const layout of stored) {
      const snapshot = reconcileSnapshot(layout, declared);

      assert.deepEqual(panesByDock(snapshot), {
        left: ["hierarchy"],
        right: ["inspector", "layers"]
      });
      assert.deepEqual(snapshot.floating, {});
    }
  });

  test("a locked pane keeps floating when that is what was authored", () => {
    const geometry = { x: 12, y: 12 };
    const snapshot = reconcileSnapshot(
      storedLayout({ left: ["hierarchy", "assets"] }),
      declaredLayout({ left: ["hierarchy"] }, {
        floating: [{ key: "assets", geometry }],
        locked: ["assets"]
      })
    );

    assert.deepEqual(panesByDock(snapshot).left, ["hierarchy"]);
    assert.deepEqual(snapshot.floating.assets, geometry);
  });
});
