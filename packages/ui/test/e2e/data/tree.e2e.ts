// Import Third-party Dependencies
import { measureBox } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect,
  type Locator
} from "../fixtures.ts";
import {
  TREE_SELECTOR,
  findRow
} from "../support/tree.ts";

function swatchOrder(
  row: Locator
): Promise<string[]> {
  return row.evaluate((element) => [...element.querySelectorAll(".swatch, .label")]
    .map((part) => part.className));
}

function readRails(
  row: Locator
): Promise<(string | null)[]> {
  return row.locator(".rail")
    .evaluateAll((rails) => rails.map((rail) => rail.getAttribute("data-rail")));
}

test.describe("Tree", () => {
  test.use({
    example: "data/tree"
  });

  test("titles a label only while it is cut off, unless an ancestor opts out", async({ page }) => {
    const tree = page.locator(TREE_SELECTOR);
    const label = findRow(page, "crate").locator(".label");

    await label.hover();
    await expect(label).not.toHaveAttribute("title");

    await tree.evaluate((element) => {
      (element as HTMLElement).style.width = "153px";
    });
    await page.mouse.move(0, 0);
    await label.hover();
    await expect(label).toHaveAttribute("title", "Crate");

    await tree.evaluate((element) => element.setAttribute("overflow-title", "off"));
    await page.mouse.move(0, 0);
    await label.hover();
    await expect(label).not.toHaveAttribute("title");
  });

  test("activates a swatch without selecting or renaming its row", async({ page }) => {
    const tree = page.locator(TREE_SELECTOR);
    const crate = findRow(page, "crate");
    const swatch = crate.getByRole("button", { name: "Material: Glass" });
    await tree.evaluate((element) => {
      element.addEventListener("jolly-activate-swatch", (event) => {
        if (event instanceof CustomEvent) {
          element.setAttribute("data-swatch", event.detail.id);
        }
      });
    });

    await swatch.click();
    await expect(tree).toHaveAttribute("data-swatch", "crate");
    await expect(crate).toHaveAttribute("aria-selected", "false");

    await swatch.dblclick();
    await expect(crate.locator(".rename")).toHaveCount(0);
  });

  test("draws the swatch before the label when its position is start", async({ page }) => {
    const tree = page.locator(TREE_SELECTOR);
    const crate = findRow(page, "crate");

    expect(await swatchOrder(crate)).toEqual(["label", "swatch"]);

    await tree.evaluate((element) => element.setAttribute("swatch-position", "start"));

    await expect.poll(() => swatchOrder(crate)).toEqual(["swatch", "label"]);
  });

  test("lets the page space the swatch through its part", async({ page }) => {
    const tree = page.locator(TREE_SELECTOR);
    const swatch = findRow(page, "crate").getByRole("button", { name: "Material: Glass" });
    await tree.evaluate((element) => {
      element.setAttribute("swatch-position", "start");
      const style = document.createElement("style");
      style.textContent = "jolly-tree::part(swatch) { margin-inline-end: 12px; }";
      const root = element.getRootNode();
      (root instanceof ShadowRoot ? root : document.head).append(style);
    });

    await expect(swatch).toHaveCSS("margin-inline-end", "12px");
  });

  test("shows an empty swatch only on a hovered or selected row", async({ page }) => {
    const barrel = findRow(page, "barrel");
    const swatch = barrel.getByRole("button", { name: "Add material" });
    await expect(swatch).toBeHidden();

    await barrel.hover();
    await expect(swatch).toBeVisible();
  });

  test("renders ordered badges after the detail", async({ page }) => {
    const badges = findRow(page, "camera").locator(".badge");

    await expect(badges).toHaveCount(2);
    await expect(badges.nth(0)).toHaveAttribute("aria-label", "Ada");
    await expect(badges.nth(1)).toHaveAttribute("aria-label", "Lin");
    await expect(badges.nth(0)).toHaveCSS("background-color", "rgb(224, 86, 122)");
    const iconBadge = findRow(page, "camera").locator(".badge-icon");
    await expect(iconBadge).toHaveAttribute("name", "lock");
    await expect(iconBadge).toHaveAttribute("aria-label", "Locked by Ada");
    await expect(iconBadge).toHaveCSS("color", "rgb(227, 162, 26)");
    await expect(findRow(page, "scene").locator(".badges")).toHaveCount(0);
    await expect(findRow(page, "camera").locator(".detail")).toHaveText("2 lights");
    await expect(findRow(page, "scene").locator(".detail")).toHaveCount(0);

    const [detail, badge] = await Promise.all([
      measureBox(findRow(page, "camera").locator(".detail")),
      measureBox(badges.nth(0))
    ]);
    expect(detail.x).toBeLessThan(badge.x);
  });

  test("connects each row to its parent and ends the line at the last child", async({ page }) => {
    expect(await readRails(findRow(page, "scene"))).toEqual(["start"]);
    expect(await readRails(findRow(page, "camera"))).toEqual(["tee"]);
    expect(await readRails(findRow(page, "barrel"))).toEqual(["blank", "elbow"]);

    const [guides, content] = await Promise.all([
      measureBox(findRow(page, "barrel").locator(".guides")),
      measureBox(findRow(page, "barrel").locator(".content"))
    ]);
    expect(guides.width).toBe(32);
    expect(content.x).toBe(guides.x + guides.width);
  });

  test("drops a non-collapsible branch's line from its icon", async({ page }) => {
    const layouts = [
      { reserveToggle: "level", iconSize: "12px", indent: "16px" },
      { reserveToggle: "level", iconSize: "12px", indent: "24px" },
      { reserveToggle: "tree", iconSize: "16px", indent: "16px" }
    ] as const;
    for (const layout of layouts) {
      const label = `${layout.reserveToggle}, ${layout.indent} indent`;
      await page.locator(TREE_SELECTOR).evaluate((
        tree: HTMLElementTagNameMap["jolly-tree"],
        sizes
      ) => {
        tree.reserveToggle = sizes.reserveToggle;
        tree.style.setProperty("--jolly-tree-icon-size", sizes.iconSize);
        tree.style.setProperty("--jolly-tree-indent", sizes.indent);
        tree.nodes = [
          {
            id: "folder",
            label: "Folder",
            icon: "check",
            children: [{ id: "file", label: "File" }]
          },
          {
            id: "owner",
            label: "Owner",
            icon: "search",
            collapsible: false,
            children: [{ id: "companion", label: "Companion", icon: "info" }]
          }
        ];
      }, layout);
      const owner = findRow(page, "owner");
      const [icon, start, elbow, companionIcon] = await Promise.all([
        measureBox(owner.locator(".node-icon")),
        measureBox(owner.locator(".rail[data-rail='start'] .vertical")),
        measureBox(findRow(page, "companion").locator(".rail[data-rail='elbow'] .vertical")),
        measureBox(findRow(page, "companion").locator(".node-icon"))
      ]);
      const iconCenter = icon.x + (icon.width / 2);

      expect(Math.abs(start.x + 0.5 - iconCenter), label).toBeLessThanOrEqual(1);
      expect(elbow.x, label).toBe(start.x);
      expect(start.y, label).toBeGreaterThanOrEqual(icon.y + icon.height);
      expect(companionIcon.x, label).toBeGreaterThan(elbow.x);
    }
  });

  test("announces a row avatar's presence", async({ page }) => {
    await page.locator(TREE_SELECTOR).evaluate((tree: HTMLElementTagNameMap["jolly-tree"]) => {
      tree.nodes = [
        {
          id: "ada",
          label: "Ada",
          avatar: { peerId: "ada", presence: "offline" }
        }
      ];
    });

    await expect(findRow(page, "ada").getByRole("img", { name: "Offline" })).toBeVisible();
  });

  test("highlights a leaf from the row start and aligns its icon with branches", async({ page }) => {
    await page.locator(TREE_SELECTOR).evaluate((tree: HTMLElementTagNameMap["jolly-tree"]) => {
      tree.indentGuides = false;
    });
    const [lighting, lightingContent, lightingIcon, sceneIcon] = await Promise.all([
      measureBox(findRow(page, "lighting")),
      measureBox(findRow(page, "lighting").locator(".content")),
      measureBox(findRow(page, "lighting").locator(".node-icon")),
      measureBox(findRow(page, "scene").locator(".node-icon"))
    ]);

    expect(lightingContent.x).toBe(lighting.x);
    expect(lightingContent.x + lightingContent.width).toBe(lighting.x + lighting.width);
    expect(lightingIcon.x).toBe(sceneIcon.x);
    await expect(findRow(page, "camera").locator(".toggle-spacer")).toHaveCount(1);
    await expect(findRow(page, "crate").locator(".toggle-spacer")).toHaveCount(0);

    await page.locator(TREE_SELECTOR).evaluate((tree: HTMLElementTagNameMap["jolly-tree"]) => {
      tree.nodes = [{ id: "flat", label: "Flat" }];
    });
    await expect(page.locator(`${TREE_SELECTOR} .toggle-spacer`)).toHaveCount(0);
  });

  test("keeps a leaf's toggle space outside the highlight under guides", async({ page }) => {
    const [camera, props, cameraLabel, propsLabel, lighting, scene] = await Promise.all([
      measureBox(findRow(page, "camera").locator(".content")),
      measureBox(findRow(page, "props").locator(".content")),
      measureBox(findRow(page, "camera").locator(".label")),
      measureBox(findRow(page, "props").locator(".label")),
      measureBox(findRow(page, "lighting").locator(".content")),
      measureBox(findRow(page, "scene").locator(".content"))
    ]);

    expect(camera.x).toBe(props.x);
    expect(cameraLabel.x).toBe(propsLabel.x);
    expect(lighting.x).toBe(scene.x);
  });

  test("selects with modifiers and keeps one roving focus row", async({ page }) => {
    const camera = findRow(page, "camera");
    const props = findRow(page, "props");

    await camera.click();
    await props.click({ modifiers: ["Control"] });

    await expect(camera).toHaveAttribute("aria-selected", "true");
    await expect(props).toHaveAttribute("aria-selected", "true");
    await expect(camera).toHaveAttribute("tabindex", "0");
    await expect(page.locator(`${TREE_SELECTOR} .row[tabindex="0"]`)).toHaveCount(1);
  });

  test("keeps a row selected on empty-area and ctrl clicks when a selection is required", async({ page }) => {
    const rows = page.locator(`${TREE_SELECTOR} .rows`);
    const camera = findRow(page, "camera");
    const { height } = await measureBox(rows);

    await camera.click();
    await rows.click({ position: { x: 8, y: height - 8 } });
    await expect(camera).toHaveAttribute("aria-selected", "false");

    await page.locator(TREE_SELECTOR).evaluate((element: HTMLElementTagNameMap["jolly-tree"]) => {
      element.requireSelection = true;
    });
    await camera.click();
    await rows.click({ position: { x: 8, y: height - 8 } });
    await camera.click({ modifiers: ["Control"] });
    await expect(camera).toHaveAttribute("aria-selected", "true");
  });

  test("navigates expansion and activation from the keyboard", async({ page }) => {
    const tree = page.locator(TREE_SELECTOR);
    const scene = findRow(page, "scene");
    const camera = findRow(page, "camera");

    await scene.click();
    await scene.press("ArrowRight");
    await expect(camera).toHaveAttribute("tabindex", "0");

    await tree.evaluate((element) => {
      element.addEventListener("jolly-activate", (event) => {
        if (event instanceof CustomEvent) {
          element.setAttribute("data-activated", `${event.detail.id}:${event.detail.shiftKey}`);
        }
      }, { once: true });
    });
    await camera.press("Shift+Enter");
    await expect(tree).toHaveAttribute("data-activated", "camera:true");

    await scene.click();
    await scene.press("ArrowLeft");
    await expect(camera).toHaveCount(0);
  });

  test("commits and cancels rename while restoring row focus", async({ page }) => {
    const camera = findRow(page, "camera");
    await camera.dblclick();
    await camera.locator(".rename").fill("Lens");
    await camera.locator(".rename").press("Enter");
    await expect(camera.locator(".label")).toHaveText("Lens");
    await expect(camera).toBeFocused();

    const crate = findRow(page, "crate");
    await crate.dblclick();
    await crate.locator(".rename").fill("Discarded");
    await crate.locator(".rename").press("Escape");
    await expect(crate.locator(".label")).toHaveText("Crate");
    await expect(crate).toBeFocused();
  });

  test("keeps a refused rename open and drops it on blur", async({ page }) => {
    const tree = page.locator(TREE_SELECTOR);
    await tree.evaluate((element: HTMLElementTagNameMap["jolly-tree"]) => {
      element.validateRename = ({ name }) => (name === "Crate" ? "Name taken" : null);
    });

    const camera = findRow(page, "camera");
    const field = camera.locator(".rename");
    await camera.dblclick();
    await field.fill("Crate");
    await expect(camera.locator(".rename-error")).toHaveText("Name taken");
    await field.press("Enter");
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute("aria-invalid", "true");

    await field.fill("Lens");
    await expect(camera.locator(".rename-error")).toHaveCount(0);
    await field.press("Enter");
    await expect(camera.locator(".label")).toHaveText("Lens");

    await camera.dblclick();
    await field.fill("Crate");
    await field.blur();
    await expect(field).toHaveCount(0);
    await expect(camera.locator(".label")).toHaveText("Lens");
  });

  test("marks a row carrying a warning", async({ page }) => {
    const tree = page.locator(TREE_SELECTOR);
    await tree.evaluate((element: HTMLElementTagNameMap["jolly-tree"]) => {
      type Node = typeof element.nodes[number];
      function flag(
        nodes: Node[]
      ): Node[] {
        return nodes.map((node) => {
          return {
            ...node,
            ...node.id === "crate" ? { warning: "Duplicate name" } : {},
            ...node.children === undefined ? {} : { children: flag(node.children) }
          };
        });
      }
      element.nodes = flag(element.nodes);
    });

    const crate = findRow(page, "crate");
    await expect(crate).toHaveAttribute("data-warning", "true");
    await expect(crate.locator(".warning")).toHaveAttribute("aria-label", "Duplicate name");
    await expect(findRow(page, "camera")).not.toHaveAttribute("data-warning");
  });

  test("keeps renaming while the pointer selects text in the field", async({ page }) => {
    const camera = findRow(page, "camera");
    await camera.dblclick();
    const field = camera.locator(".rename");
    const box = await measureBox(field);

    await field.click();
    await page.mouse.move(box.x + 2, box.y + (box.height / 2));
    await page.mouse.down();
    await page.mouse.move(box.x + (box.width / 2), box.y + (box.height / 2), { steps: 4 });
    await page.mouse.up();

    await expect(field).toBeFocused();
    await expect(page.locator(`${TREE_SELECTOR} .row[data-dragging="true"]`)).toHaveCount(0);
    await field.fill("Lens");
    await field.press("Enter");
    await expect(camera.locator(".label")).toHaveText("Lens");
  });

  test("activates on double-click and renames on request when opted in", async({ page }) => {
    const tree = page.locator(TREE_SELECTOR);
    const camera = findRow(page, "camera");
    await tree.evaluate((element: HTMLElementTagNameMap["jolly-tree"]) => {
      element.activateOnDoubleClick = true;
      element.addEventListener("jolly-activate", (event) => {
        if (event instanceof CustomEvent) {
          element.setAttribute("data-activated", event.detail.id);
        }
      }, { once: true });
    });

    await camera.dblclick();
    await expect(tree).toHaveAttribute("data-activated", "camera");
    await expect(camera.locator(".rename")).toHaveCount(0);

    const started = await tree.evaluate(
      (element: HTMLElementTagNameMap["jolly-tree"]) => element.beginRename("camera")
    );
    expect(started).toBe(true);
    await camera.locator(".rename").fill("Lens");
    await camera.locator(".rename").press("Enter");
    await expect(camera.locator(".label")).toHaveText("Lens");
  });
});
