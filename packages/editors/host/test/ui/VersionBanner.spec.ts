// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  readDetail,
  type Button,
  type JollyChangeDetail
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { VersionBanner } from "#src/ui/VersionBanner.ts";
import "#src/ui/VersionBanner.ts";

async function mount(
  rights: Partial<Pick<VersionBanner, "canRestore" | "canDelete" | "disabled">> = {}
): Promise<VersionBanner> {
  const element = document.createElement("jolly-editor-version-banner");
  element.label = "v1";
  element.detail = "02/12 · before lighting";
  Object.assign(element, rights);
  document.body.append(element);
  await element.updateComplete;

  return element;
}

function button(
  element: VersionBanner,
  id: string
): Button {
  const found = element.renderRoot.querySelector<Button>(`#${id}`);
  assert.ok(found);

  return found;
}

function listen(
  element: VersionBanner
): string[] {
  const events: string[] = [];
  element.addEventListener("jolly-change", (event) => {
    const detail = readDetail<JollyChangeDetail<string | null>>(event);
    events.push(`change ${detail?.value}`);
  });
  element.addEventListener("jolly-restore", () => events.push("restore"));
  element.addEventListener("jolly-delete", () => events.push("delete"));

  return events;
}

describe("VersionBanner", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("shows the viewed version and asks to go back to the current one", async() => {
    const element = await mount();
    const events = listen(element);

    button(element, "back-to-current").click();

    assert.equal(element.renderRoot.querySelector(".tag")?.textContent, "v1");
    assert.equal(
      element.renderRoot.querySelector(".detail")?.textContent,
      "02/12 · before lighting"
    );
    assert.deepEqual(events, ["change null"]);
  });

  test("asks to restore or delete the version when the role allows it", async() => {
    const element = await mount({
      canRestore: true,
      canDelete: true
    });
    const events = listen(element);

    button(element, "restore-version").click();
    button(element, "delete-version").click();

    assert.deepEqual(events, ["restore", "delete"]);
  });

  test("greys out what the role refuses and every action while disabled", async() => {
    const refused = await mount();
    const busy = await mount({
      canRestore: true,
      canDelete: true,
      disabled: true
    });

    assert.deepEqual(
      ["restore-version", "delete-version"].map((id) => button(refused, id).disabled),
      [true, true]
    );
    assert.deepEqual(
      ["back-to-current", "restore-version", "delete-version"].map((id) => button(busy, id).disabled),
      [true, true, true]
    );
  });
});
