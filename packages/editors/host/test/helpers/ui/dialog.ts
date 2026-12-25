// Import Node.js Dependencies
import type { TestContext } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Button } from "@jolly-pixel/ui/elements/button";
import type { Dialog } from "@jolly-pixel/ui/elements/dialog";

export async function openDialog(
  t: TestContext
) {
  const dialog = await t.waitFor(() => {
    const element = document.querySelector<Dialog>("jolly-dialog");
    assert.ok(element?.open);

    return element;
  });
  t.after(() => document.body.replaceChildren());

  return {
    dialog,
    buttons: new Map(Array.from(
      dialog.querySelectorAll<Button>("jolly-button"),
      (button) => [button.textContent?.trim(), button]
    ))
  };
}
