// Import Node.js Dependencies
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import type { LitElement } from "lit";

export async function mount<TElement extends LitElement>(
  element: TElement
) {
  document.body.append(element);
  await element.updateComplete;

  function all(
    selector: string
  ): HTMLElement[] {
    return Array.from(element.renderRoot.querySelectorAll<HTMLElement>(selector));
  }
  function find(
    selector: string
  ): HTMLElement {
    const [found] = all(selector);
    assert.ok(found, selector);

    return found;
  }

  return {
    element,
    all,
    find,
    text: (selector: string) => readText(find(selector)),
    async click(
      selector: string
    ): Promise<void> {
      find(selector).click();
      await settle(element);
    },
    async change(
      selector: string,
      value: unknown
    ): Promise<void> {
      find(selector).dispatchEvent(new CustomEvent("jolly-change", {
        detail: { value }
      }));
      await settle(element);
    },
    [Symbol.dispose]: () => element.remove()
  };
}

export async function settle(
  element: LitElement
): Promise<void> {
  await setImmediate();
  await element.updateComplete;
}

export function readText(
  node: Node
): string {
  return (node.textContent ?? "").replace(/\s+/g, " ").trim();
}

export async function answerConfirm(
  answer: "confirm" | "cancel"
): Promise<string> {
  await setImmediate();
  const dialog = [...document.querySelectorAll("jolly-dialog")].at(-1);
  const button = dialog?.querySelector<HTMLElement>(`[data-action="${answer}"]`);
  assert.ok(dialog && button, "no confirm dialog is open");
  const { heading } = dialog;
  button.click();
  await setImmediate();
  dialog.remove();

  return heading;
}
