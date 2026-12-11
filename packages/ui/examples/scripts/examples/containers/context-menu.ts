// Import Internal Dependencies
import "../../../../src/containers/context-menu/ContextMenu.ts";
import type { ContextMenuEntry } from "../../../../src/containers/context-menu/ContextMenu.ts";
import { createSimpleExample } from "../shared/example.ts";
import { text } from "../shared/containerBuilders.ts";

// CONSTANTS
const kEdgeRow = "Wing";
const kRows = ["Torso", "Arm", "Locked leg", kEdgeRow];

function buildMenuEntries(
  row: string
): ContextMenuEntry[] {
  const locked = row.startsWith("Locked");

  return [
    {
      id: "rename",
      label: "Rename",
      disabled: locked
    },
    {
      id: "duplicate",
      label: "Duplicate",
      icon: "plus"
    },
    {
      id: "add",
      label: "Add",
      disabled: locked,
      items: [
        {
          id: "add-bone",
          label: "Bone"
        },
        {
          id: "add-light",
          label: "Light"
        },
        {
          id: "add-shape",
          label: "Shape",
          items: [
            {
              id: "add-cube",
              label: "Cube"
            },
            {
              id: "add-sphere",
              label: "Sphere"
            }
          ]
        }
      ]
    },
    "separator",
    {
      id: "delete",
      label: "Delete",
      icon: "close",
      intent: "danger",
      disabled: locked
    }
  ];
}

function buildOptionEntries(
  grid: boolean
): ContextMenuEntry[] {
  return [
    {
      id: "export",
      label: "Export everything"
    },
    {
      id: "settings",
      label: "Settings"
    },
    "separator",
    {
      id: "grid",
      label: "Show grid",
      checked: grid
    }
  ];
}

export const CONTEXT_MENU_EXAMPLE = createSimpleExample(
  () => {
    const root = document.createElement("div");
    const menu = document.createElement("jolly-context-menu");
    menu.id = "row-menu";
    menu.label = "Row actions";
    let target = "";

    const rows = kRows.map((name) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "row";
      row.textContent = name;
      row.style.display = "block";
      if (name === kEdgeRow) {
        row.style.marginInlineStart = "auto";
      }
      row.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        row.focus();
        target = name;
        menu.items = buildMenuEntries(name);
        menu.openAt(event.clientX, event.clientY);
      });

      return row;
    });
    menu.addEventListener("jolly-context-action", (event) => {
      root.dataset.result = `${event.detail.id}:${target}`;
    });

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "options";
    trigger.textContent = "Options";
    trigger.style.display = "block";
    trigger.style.marginInline = "auto";
    const triggerMenu = document.createElement("jolly-context-menu");
    triggerMenu.id = "options-menu";
    triggerMenu.label = "Options";
    triggerMenu.align = "end";
    triggerMenu.hover = true;
    let grid = true;
    triggerMenu.items = buildOptionEntries(grid);
    trigger.addEventListener("click", triggerMenu.onTriggerClick);
    trigger.addEventListener("pointerenter", triggerMenu.onTriggerPointerEnter);
    trigger.addEventListener("pointerleave", triggerMenu.onTriggerPointerLeave);
    triggerMenu.addEventListener("jolly-context-action", (event) => {
      if (event.detail.id === "grid") {
        grid = !grid;
        triggerMenu.items = buildOptionEntries(grid);
      }
      root.dataset.result = `${event.detail.id}:Options`;
    });

    root.append(
      text("Right-click a row, or focus it and press Shift+F10."),
      text("Wing sits at the right edge, so its submenus open on the left."),
      ...rows,
      text("Options opens below its button on hover or click, aligned to its end."),
      trigger,
      menu,
      triggerMenu
    );

    return root;
  }
);
