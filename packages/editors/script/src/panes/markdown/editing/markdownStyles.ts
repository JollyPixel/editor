export const MARKDOWN_STYLES = `
  :host {
    position: relative;
    display: block;
  }

  .marks {
    position: absolute;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    pointer-events: none;
  }

  :host([hidden]) {
    display: none;
  }

  article {
    max-width: var(--jolly-markdown-width, 80ch);
    margin-inline: auto;
    line-height: 1.6;
  }

  article > :first-child {
    margin-top: 0;
  }

  h1,
  h2 {
    padding-bottom: var(--jolly-space-1);
    border-bottom: 1px solid var(--jolly-border);
  }

  a {
    color: var(--jolly-accent-text);
  }

  code,
  pre {
    font-family: ui-monospace, "Cascadia Code", "SF Mono", Consolas, monospace;
    font-size: 0.9em;
  }

  code {
    padding: 0.1em 0.3em;
    border-radius: var(--jolly-radius-sm);
    background: var(--jolly-control-bg);
  }

  pre {
    overflow: auto;
    padding: var(--jolly-space-3) var(--jolly-space-4);
    border: 1px solid var(--jolly-divider);
    border-radius: var(--jolly-radius-md);
    background: var(--jolly-control-bg-muted);
    line-height: 1.5;
  }

  pre code {
    padding: 0;
    background: none;
    color: var(--code-foreground);
  }

  blockquote {
    margin-inline: 0;
    padding-inline-start: var(--jolly-space-3);
    border-inline-start: 3px solid var(--jolly-border-strong);
    color: var(--jolly-text-muted);
  }

  table {
    border-collapse: collapse;
  }

  th,
  td {
    padding: var(--jolly-space-1) var(--jolly-space-2);
    border: 1px solid var(--jolly-border);
  }

  img {
    max-width: 100%;
  }

  jolly-markdown-toolbar {
    position: sticky;
    z-index: 1;
    top: 0;
    padding-block: var(--jolly-space-2);
    padding-inline: max(0px, (100% - var(--jolly-markdown-width, 80ch)) / 2);
    margin-bottom: var(--jolly-space-4);
    border-bottom: 1px solid var(--jolly-divider);
    background: var(--jolly-markdown-background, var(--jolly-surface));
  }

  .island {
    position: relative;
  }

  .island > .edit-source {
    position: absolute;
    top: 0;
    right: 0;
    display: none;
    height: 28px;
    padding-inline: var(--jolly-space-2);
    border: 0;
    border-radius: var(--jolly-radius-sm);
    background: var(--jolly-accent-fill);
    color: var(--jolly-text-on-fill);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }

  .island > .edit-source:hover {
    background: var(--jolly-accent-fill-hover);
  }

  .island.selected {
    border-radius: var(--jolly-radius-sm);
    outline: 2px solid var(--jolly-accent-fill);
    outline-offset: 4px;
  }

  .island.selected > .edit-source {
    display: block;
  }

  :host([editable]) article {
    min-height: 4em;
    padding-bottom: 4em;
    outline: none;
    caret-color: var(--jolly-accent-text);
    cursor: text;
  }

  :host([editable]) .island {
    cursor: default;
  }

  :host([editable]) pre {
    position: relative;
    white-space: pre-wrap;
  }

  article[data-empty] > :first-child::before {
    float: inline-start;
    height: 0;
    color: var(--jolly-text-muted);
    content: "Write something.";
    pointer-events: none;
  }

  ::highlight(markdown-link) {
    background: color-mix(in oklab, var(--jolly-accent-fill) 45%, transparent);
  }

  input.language {
    position: absolute;
    top: var(--jolly-space-2);
    right: var(--jolly-space-2);
    width: 9ch;
    padding: 2px var(--jolly-space-1);
    border: 0;
    border-radius: var(--jolly-radius-sm);
    background: transparent;
    color: var(--jolly-text-muted);
    font: inherit;
    text-align: end;
  }

  input.language:is(:hover, :focus) {
    outline: none;
    background: var(--jolly-control-bg);
    color: var(--jolly-text);
  }

  textarea.source {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin-block: 1em;
    padding: var(--jolly-space-3) var(--jolly-space-4);
    border: 1px solid var(--jolly-divider);
    border-radius: var(--jolly-radius-md);
    outline: none;
    background: var(--jolly-control-bg-muted);
    color: var(--jolly-text);
    font-family: ui-monospace, "Cascadia Code", "SF Mono", Consolas, monospace;
    font-size: 0.9em;
    line-height: 1.5;
    resize: none;
    field-sizing: content;
  }
`;
