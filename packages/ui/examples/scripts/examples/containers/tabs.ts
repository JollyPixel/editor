// Import Internal Dependencies
import "../../../../src/containers/tabs/Tab.ts";
import "../../../../src/containers/tabs/Tabs.ts";
import "../../../../src/controls/button/Button.ts";
import type {
  Tab,
  TabStatus
} from "../../../../src/containers/tabs/Tab.ts";
import type {
  Tabs,
  TabsVariant
} from "../../../../src/containers/tabs/Tabs.ts";
import type {
  GalleryExample,
  GalleryOptionValues
} from "../../types.ts";

type TabsOptionKey =
  | "skew"
  | "line"
  | "vertical"
  | "closable"
  | "badges"
  | "action"
  | "icons"
  | "addButton"
  | "preselected"
  | "modified"
  | "status"
  | "reorderable"
  | "detachable"
  | "detached";

interface SampleTab {
  value: string;
  badge: string;
  disabled?: boolean;
}

// CONSTANTS
const kPreselectedTab = "stone";
const kModifiedTab = "water";
const kBusyTab = "grass";
const kFailedTab = "stone";
const kDetachedTab = "water";
const kSampleTabs: SampleTab[] = [
  { value: "grass", badge: "12" },
  { value: "stone", badge: "3" },
  { value: "water", badge: "7" },
  { value: "lava", badge: "0", disabled: true }
];

function buildTab(
  sample: SampleTab
): Tab {
  const tab = document.createElement("jolly-tab");
  tab.value = sample.value;
  tab.label = sample.value;
  tab.disabled = sample.disabled ?? false;
  tab.dataset.badge = sample.badge;
  tab.textContent = `${sample.value} panel`;

  return tab;
}

function tabStatus(
  value: string
): TabStatus {
  if (value === kBusyTab) {
    return "busy";
  }

  return value === kFailedTab ? "failed" : "idle";
}

function buildAddButton(
  tabs: Tabs,
  decorate: (tab: Tab) => Tab
): HTMLElement {
  let created = 0;
  const add = document.createElement("jolly-button");
  add.slot = "list-end";
  add.icon = "plus";
  add.iconOnly = true;
  add.label = "Add tab";
  add.addEventListener("click", () => {
    created += 1;
    const tab = buildTab({
      value: `texture-${created}`,
      badge: "0"
    });
    tabs.value = tab.value;
    tabs.append(decorate(tab));
  });

  return add;
}

function tabsVariant(
  options: GalleryOptionValues<TabsOptionKey>
): TabsVariant {
  if (options.line) {
    return "line";
  }

  return options.skew ? "skew" : "default";
}

function buildTabs(
  options: GalleryOptionValues<TabsOptionKey>
): Tabs {
  const tabs = document.createElement("jolly-tabs");
  tabs.variant = tabsVariant(options);
  tabs.orientation = options.vertical ? "vertical" : "horizontal";
  tabs.reorderable = options.reorderable;
  if (options.preselected) {
    tabs.value = kPreselectedTab;
  }

  function decorate(
    tab: Tab
  ): Tab {
    tab.closable = options.closable;
    tab.badge = options.badges ? tab.dataset.badge ?? "" : "";
    tab.action = options.action ? "search" : "";
    tab.actionLabel = "Inspect";
    tab.icon = options.icons ? "folder" : "";
    tab.detachable = options.detachable;
    tab.detached = options.detached && tab.value === kDetachedTab;
    tab.modified = options.modified && tab.value === kModifiedTab;
    if (options.status) {
      tab.status = tabStatus(tab.value);
    }

    return tab;
  }

  tabs.append(
    ...kSampleTabs.map((sample) => decorate(buildTab(sample)))
  );
  if (options.addButton) {
    tabs.append(buildAddButton(tabs, decorate));
  }

  tabs.addEventListener("jolly-tab-close", (event) => {
    const closed = [...tabs.querySelectorAll("jolly-tab")].find(
      (tab) => tab.value === event.detail.value
    );
    closed?.remove();
  });
  tabs.addEventListener("jolly-tab-reorder", (event) => {
    const all = [...tabs.querySelectorAll("jolly-tab")];
    const moved = all.find((tab) => tab.value === event.detail.value);
    if (moved !== undefined) {
      const rest = all.filter((tab) => tab !== moved);
      tabs.insertBefore(moved, rest[event.detail.index] ?? null);
    }
  });
  tabs.addEventListener("jolly-tab-detach", (event) => {
    tabs.dataset.detach = event.detail.value;
  });
  tabs.addEventListener("jolly-tab-action", (event) => {
    tabs.dataset.action = event.detail.value;
  });
  tabs.addEventListener("jolly-tab-edit", (event) => {
    tabs.dataset.edit = event.detail.value;
  });
  tabs.addEventListener("jolly-tab-context-request", (event) => {
    tabs.dataset.context = event.detail.value;
  });

  return tabs;
}

export const TABS_EXAMPLE: GalleryExample<TabsOptionKey> = {
  options: [
    {
      key: "skew",
      label: "Skew variant"
    },
    {
      key: "line",
      label: "Line variant"
    },
    {
      key: "vertical",
      label: "Vertical"
    },
    {
      key: "closable",
      label: "Closable"
    },
    {
      key: "badges",
      label: "Badges"
    },
    {
      key: "action",
      label: "Action"
    },
    {
      key: "icons",
      label: "Icons"
    },
    {
      key: "addButton",
      label: "Add button"
    },
    {
      key: "preselected",
      label: "Preselected value"
    },
    {
      key: "modified",
      label: "Modified"
    },
    {
      key: "status",
      label: "Loading status"
    },
    {
      key: "reorderable",
      label: "Reorderable"
    },
    {
      key: "detachable",
      label: "Detachable"
    },
    {
      key: "detached",
      label: "Detached"
    }
  ],
  render(host, options) {
    host.append(buildTabs(options));
  }
};
