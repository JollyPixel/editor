// Import Internal Dependencies
import type { MarkdownBlockType } from "./MarkdownWriter.ts";

export type InlineFormat = "bold" | "italic" | "strike" | "code";

export interface MarkdownFormatActions {
  format(format: InlineFormat): void;
  retype(type: MarkdownBlockType): void;
  openLink(): void;
  link(url: string): void;
  restoreFocus(): void;
}

interface FormatButton {
  readonly label: string;
  readonly title: string;
  readonly className?: string;
  readonly run: (actions: MarkdownFormatActions) => void;
}

// CONSTANTS
const kInlineButtons: readonly FormatButton[] = [
  {
    label: "B",
    title: "Bold (Ctrl+B)",
    className: "bold",
    run: (actions) => actions.format("bold")
  },
  {
    label: "I",
    title: "Italic (Ctrl+I)",
    className: "italic",
    run: (actions) => actions.format("italic")
  },
  {
    label: "S",
    title: "Strikethrough",
    className: "strike",
    run: (actions) => actions.format("strike")
  },
  {
    label: "</>",
    title: "Inline code",
    className: "mono",
    run: (actions) => actions.format("code")
  },
  {
    label: "Link",
    title: "Link (Ctrl+K)",
    run: (actions) => actions.openLink()
  }
];
const kBlockButtons: readonly FormatButton[] = [
  {
    label: "¶",
    title: "Paragraph",
    run: (actions) => actions.retype("paragraph")
  },
  {
    label: "H1",
    title: "Heading 1",
    run: (actions) => actions.retype("heading-1")
  },
  {
    label: "H2",
    title: "Heading 2",
    run: (actions) => actions.retype("heading-2")
  },
  {
    label: "H3",
    title: "Heading 3",
    run: (actions) => actions.retype("heading-3")
  },
  {
    label: "❝",
    title: "Quote",
    run: (actions) => actions.retype("quote")
  },
  {
    label: "•",
    title: "Bulleted list",
    run: (actions) => actions.retype("bullet-list")
  },
  {
    label: "1.",
    title: "Numbered list",
    run: (actions) => actions.retype("ordered-list")
  }
];

export const FORMAT_BAR_STYLES = `
  .format-bar {
    position: sticky;
    z-index: 1;
    top: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    margin-bottom: var(--jolly-space-2);
    padding: var(--jolly-space-1);
    border: 1px solid var(--jolly-border);
    border-radius: var(--jolly-radius-md);
    background: var(--jolly-surface-raised);
  }

  .format-bar[hidden] {
    display: none;
  }

  .format-bar button {
    min-width: 28px;
    height: 26px;
    padding-inline: var(--jolly-space-1);
    border: 0;
    border-radius: var(--jolly-radius-sm);
    background: transparent;
    color: var(--jolly-text);
    font: inherit;
    font-size: 0.85em;
    cursor: pointer;
  }

  .format-bar button:hover:not(:disabled) {
    background: var(--jolly-control-bg-hover);
  }

  .format-bar button:disabled {
    color: var(--jolly-text-muted);
    cursor: default;
    opacity: 0.5;
  }

  .format-bar .bold {
    font-weight: 700;
  }

  .format-bar .italic {
    font-style: italic;
  }

  .format-bar .strike {
    text-decoration: line-through;
  }

  .format-bar .mono {
    font-family: ui-monospace, "Cascadia Code", "SF Mono", Consolas, monospace;
  }

  .format-bar .divider {
    width: 1px;
    height: 18px;
    margin-inline: var(--jolly-space-1);
    background: var(--jolly-border);
  }

  .format-bar input {
    flex: 1 1 12em;
    min-width: 8em;
    height: 26px;
    padding-inline: var(--jolly-space-2);
    border: 1px solid var(--jolly-border);
    border-radius: var(--jolly-radius-sm);
    background: var(--jolly-control-bg);
    color: var(--jolly-text);
    font: inherit;
  }

  .format-bar input[hidden] {
    display: none;
  }
`;

export class MarkdownFormatBar {
  readonly element: HTMLElement;

  #buttons: HTMLButtonElement[] = [];
  #linkInput: HTMLInputElement;
  #actions: MarkdownFormatActions;

  constructor(
    actions: MarkdownFormatActions
  ) {
    this.#actions = actions;
    this.element = document.createElement("div");
    this.element.className = "format-bar";
    this.element.setAttribute("role", "toolbar");
    this.element.setAttribute("aria-label", "Formatting");
    this.element.hidden = true;
    this.element.addEventListener("pointerdown", (event) => {
      if (!(event.target instanceof HTMLInputElement)) {
        event.preventDefault();
      }
    });

    const divider = document.createElement("span");
    divider.className = "divider";
    this.#linkInput = document.createElement("input");
    this.#linkInput.type = "url";
    this.#linkInput.placeholder = "https://… then Enter";
    this.#linkInput.setAttribute("aria-label", "Link address");
    this.#linkInput.hidden = true;
    this.#linkInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        const url = this.#linkInput.value.trim();
        this.#closeLink();
        if (url !== "") {
          this.#actions.link(url);
        }
      }
      else if (event.key === "Escape") {
        event.preventDefault();
        this.#closeLink();
      }
    });

    this.element.append(
      ...kInlineButtons.map((button) => this.#button(button)),
      divider,
      ...kBlockButtons.map((button) => this.#button(button)),
      this.#linkInput
    );
  }

  set enabled(
    value: boolean
  ) {
    for (const button of this.#buttons) {
      button.disabled = !value;
    }
    if (!value) {
      this.#linkInput.hidden = true;
    }
  }

  openLink(): void {
    this.#linkInput.value = "";
    this.#linkInput.hidden = false;
    this.#linkInput.focus();
  }

  #closeLink(): void {
    this.#linkInput.hidden = true;
    this.#actions.restoreFocus();
  }

  #button(
    button: FormatButton
  ): HTMLButtonElement {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = button.label;
    element.title = button.title;
    element.setAttribute("aria-label", button.title);
    if (button.className !== undefined) {
      element.className = button.className;
    }
    element.addEventListener("click", () => button.run(this.#actions));
    this.#buttons.push(element);

    return element;
  }
}
