// CONSTANTS
const kEscapes: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;"
};

export type HtmlValue = string | number | SafeHtml | readonly SafeHtml[];

export class SafeHtml {
  readonly value: string;

  constructor(
    value: string
  ) {
    this.value = value;
  }

  toString(): string {
    return this.value;
  }
}

export function escapeHtml(
  text: string
): string {
  return text.replace(/[&<>"']/gu, (character) => kEscapes[character]);
}

export function html(
  strings: TemplateStringsArray,
  ...values: HtmlValue[]
): SafeHtml {
  let output = strings[0];
  for (const [index, value] of values.entries()) {
    output += render(value) + strings[index + 1];
  }

  return new SafeHtml(output);
}

function render(
  value: HtmlValue
): string {
  if (value instanceof SafeHtml) {
    return value.value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => item.value).join("");
  }

  return escapeHtml(String(value));
}
