export const MARKDOWN_STYLES = `
  :host {
    display: block;
  }

  :host([hidden]) {
    display: none;
  }

  article {
    max-width: 80ch;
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

  :host([editable]) article {
    min-height: 4em;
    padding-bottom: 2em;
    cursor: text;
  }

  :host([editable]) article:empty::before {
    content: "Click to write.";
    color: var(--jolly-text-muted);
  }

  :host([editable]) article > :not([contenteditable], textarea):hover {
    border-radius: var(--jolly-radius-sm);
    outline: 1px dashed var(--jolly-border-strong);
    outline-offset: 2px;
  }

  [contenteditable] {
    border-radius: var(--jolly-radius-sm);
    outline: 1px solid var(--jolly-accent-fill);
    outline-offset: 2px;
  }

  p[contenteditable]:empty::before {
    content: "Write something.";
    color: var(--jolly-text-muted);
  }

  textarea.source {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin-block: 1em;
    padding: var(--jolly-space-2);
    border: 1px solid var(--jolly-accent-fill);
    border-radius: var(--jolly-radius-md);
    background: var(--jolly-control-bg-muted);
    color: var(--jolly-text);
    font-family: ui-monospace, "Cascadia Code", "SF Mono", Consolas, monospace;
    font-size: 0.9em;
    line-height: 1.5;
    resize: none;
    field-sizing: content;
  }
`;
