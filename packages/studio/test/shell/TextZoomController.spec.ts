// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  LitElement,
  html,
  type TemplateResult
} from "lit";

// Import Internal Dependencies
import { TextZoom } from "../../src/shell/TextZoom.ts";
import { TextZoomController } from "../../src/shell/TextZoomController.ts";

class ZoomedPage extends LitElement {
  saved = TextZoom.parse("150");
  zoom = new TextZoomController(this, {
    load: () => this.saved,
    save: (zoom) => {
      this.saved = zoom;
    },
    scroller: () => this
  });

  override render(): TemplateResult {
    return html`${this.zoom.render()}`;
  }

  button(
    label: string
  ): HTMLElement {
    const button = this.renderRoot.querySelector<HTMLElement>(`[title="${label}"]`);
    assert.ok(button);

    return button;
  }
}
customElements.define("zoomed-page", ZoomedPage);

describe("TextZoomController", () => {
  test("its buttons save the next level, stop at the largest and reset to 100%", async() => {
    const page = new ZoomedPage();
    document.body.append(page);
    await page.updateComplete;

    page.button("Larger text").click();
    await page.updateComplete;
    assert.equal(page.saved.percent, 175);
    assert.deepEqual(page.zoom.style, { "--text-zoom": "1.75" });
    assert.ok(page.button("Larger text").hasAttribute("disabled"));

    page.button("Reset text size").click();
    await page.updateComplete;
    assert.equal(page.saved.percent, 100);

    page.button("Smaller text").click();
    assert.equal(page.saved.percent, 90);
    page.remove();
  });
});
