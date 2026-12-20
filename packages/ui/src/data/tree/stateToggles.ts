// Import Third-party Dependencies
import {
  html,
  nothing,
  type TemplateResult
} from "lit";

// Import Internal Dependencies
import type { TreeLock } from "./contract.ts";

// CONSTANTS
const kStateToggles = {
  visible: {
    icon: "eye",
    activeLabel: "Hide",
    inactiveLabel: "Show"
  },
  lock: {
    icon: "lock",
    activeLabel: "Unlock",
    inactiveLabel: "Lock"
  }
} as const;
const kInheritedLock = "Locked by a row above";

export function renderStateToggle(
  kind: keyof typeof kStateToggles,
  active: boolean | undefined,
  toggle: (event: Event) => void
): TemplateResult | typeof nothing {
  if (active === undefined) {
    return nothing;
  }

  const { icon, activeLabel, inactiveLabel } = kStateToggles[kind];

  return html`
    <button
      class="${kind}-toggle"
      type="button"
      tabindex="-1"
      data-active=${active ? "true" : "false"}
      aria-label=${active ? activeLabel : inactiveLabel}
      aria-pressed=${active ? "true" : "false"}
      @click=${toggle}
    ><jolly-icon name=${icon} aria-hidden="true"></jolly-icon></button>
  `;
}

export function renderLock(
  locked: TreeLock | undefined,
  toggle: (event: Event) => void
): TemplateResult | typeof nothing {
  if (locked !== "inherited") {
    return renderStateToggle("lock", locked, toggle);
  }

  return html`
    <span
      class="lock-toggle"
      role="img"
      data-active="inherited"
      aria-label=${kInheritedLock}
      title=${kInheritedLock}
    ><jolly-icon name="lock" aria-hidden="true"></jolly-icon></span>
  `;
}
