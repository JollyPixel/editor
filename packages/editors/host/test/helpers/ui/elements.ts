// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { LitElement } from "lit";

type LitElementTag = {
  [TTag in keyof HTMLElementTagNameMap]: HTMLElementTagNameMap[TTag] extends LitElement ? TTag : never;
}[keyof HTMLElementTagNameMap];

export async function mountElement<TTag extends LitElementTag>(
  tag: TTag,
  properties: Partial<HTMLElementTagNameMap[TTag]> = {}
): Promise<HTMLElementTagNameMap[TTag]> {
  const element = Object.assign(document.createElement(tag), properties);
  document.body.append(element);
  await element.updateComplete;

  return element;
}

export function find<TElement extends Element = HTMLElement>(
  element: Element,
  selector: string
): TElement {
  const found = element.shadowRoot?.querySelector<TElement>(selector);
  assert.ok(found, selector);

  return found;
}

export function rows(
  element: Element
): HTMLButtonElement[] {
  return [...element.shadowRoot?.querySelectorAll<HTMLButtonElement>(".row") ?? []];
}

export function press(
  target: Element,
  key: string
): void {
  target.dispatchEvent(new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    composed: true
  }));
}

export function fire(
  target: EventTarget,
  type: string,
  detail?: object
): void {
  target.dispatchEvent(new CustomEvent(type, { detail }));
}

export function listen(
  target: EventTarget,
  ...types: string[]
): unknown[][] {
  const events: unknown[][] = [];
  for (const type of types) {
    target.addEventListener(type, (event) => {
      const { detail } = event as CustomEvent<{ value: unknown; } | null>;
      events.push(detail === null ? [type] : [type, detail.value]);
    });
  }

  return events;
}
