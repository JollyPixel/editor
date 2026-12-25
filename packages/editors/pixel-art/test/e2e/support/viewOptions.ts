// Import Third-party Dependencies
import {
  expect,
  type Locator
} from "@playwright/test";

export interface ViewOptionsState {
  all: boolean;
  labels: boolean;
  size: boolean;
}

export class ViewOptions {
  readonly trigger: Locator;
  readonly menu: Locator;
  readonly all: Locator;
  readonly labels: Locator;
  readonly size: Locator;

  constructor(
    panel: Locator
  ) {
    this.trigger = panel.getByRole("button", { name: "View options" });
    this.menu = panel.getByRole("dialog", { name: "View options" });
    this.all = panel.getByRole("checkbox", { name: "Show all regions" });
    this.labels = panel.getByRole("checkbox", { name: "Show region labels" });
    this.size = panel.getByRole("checkbox", { name: "Show UV size" });
  }

  async #visit(
    state: Partial<ViewOptionsState>,
    act: (checkbox: Locator, checked: boolean) => Promise<void>
  ): Promise<void> {
    await this.trigger.click();
    for (const name of ["all", "labels", "size"] as const) {
      const checked = state[name];
      if (checked !== undefined) {
        await act(this[name], checked);
      }
    }
    await this.labels.press("Escape");
  }

  async apply(
    state: Partial<ViewOptionsState>
  ): Promise<void> {
    await this.#visit(state, (checkbox, checked) => checkbox.setChecked(checked));
  }

  async expectState(
    state: Partial<ViewOptionsState>
  ): Promise<void> {
    await this.#visit(state, (checkbox, checked) => expect(checkbox).toBeChecked({ checked }));
  }
}
