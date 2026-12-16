export type MarkdownBlockType =
  | "paragraph"
  | "heading-1"
  | "heading-2"
  | "heading-3"
  | "quote"
  | "bullet-list"
  | "ordered-list";

// CONSTANTS
const kAlwaysEscaped = /[\\`*[\]<~]/g;
const kWordUnderscore = /(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu;
const kLineStartMarker = /^(\s*)(#{1,6}(?=\s|$)|>|[-+](?=\s)|\d+(?=[.)]\s))/gm;
const kNoBreakSpace = /\u00A0/g;
const kHardBreak = "\\\n";
const kHeading = /^H([1-6])$/;
const kListItemMarker = /^\s*([-+*]|\d+[.)])/;
const kUnwritable = [
  "pre",
  "table",
  "hr",
  ...["blockquote", "h1", "h2", "h3", "h4", "h5", "h6"].map((tag) => `li ${tag}`)
].join(", ");
const kMarks: Readonly<Record<string, string>> = {
  B: "**",
  STRONG: "**",
  I: "*",
  EM: "*",
  S: "~~",
  DEL: "~~",
  STRIKE: "~~"
};

export class MarkdownWriter {
  static canWrite(
    element: Element
  ): boolean {
    return element.querySelector(kUnwritable) === null;
  }

  static text(
    text: string
  ): string {
    return text
      .replace(kNoBreakSpace, " ")
      .replace(kAlwaysEscaped, "\\$&")
      .replace(kWordUnderscore, "\\_")
      .replace(
        kLineStartMarker,
        (_, indent: string, marker: string) => (
          /^\d/.test(marker) ? `${indent}${marker}\\` : `${indent}\\${marker}`
        )
      );
  }

  static inline(
    nodes: Iterable<Node>
  ): string {
    let markdown = "";
    for (const node of nodes) {
      markdown += MarkdownWriter.#node(node);
    }

    return markdown;
  }

  static block(
    element: Element,
    original = ""
  ): string {
    const heading = kHeading.exec(element.tagName);
    if (heading !== null) {
      const content = MarkdownWriter.inline(element.childNodes).replaceAll(kHardBreak, " ");

      return `${"#".repeat(Number(heading[1]))} ${content}`;
    }

    switch (element.tagName) {
      case "UL":
      case "OL": {
        const marker = kListItemMarker.exec(original)?.[1];

        return MarkdownWriter.#list(element, "", marker === "*" || marker === "+" ? marker : "-");
      }
      case "BLOCKQUOTE": {
        const blocks: string[] = [];
        for (const child of element.childNodes) {
          if (child instanceof Element) {
            blocks.push(MarkdownWriter.block(child, original));
          }
          else if ((child.textContent ?? "").trim() !== "") {
            blocks.push(MarkdownWriter.inline([child]));
          }
        }

        return MarkdownWriter.#quoted(blocks.join("\n\n"));
      }
      default:
        return MarkdownWriter.inline(element.childNodes);
    }
  }

  static retyped(
    element: Element,
    type: MarkdownBlockType
  ): string {
    const lines = MarkdownWriter.#lines(element);
    switch (type) {
      case "paragraph":
        return lines.join(kHardBreak);
      case "heading-1":
      case "heading-2":
      case "heading-3":
        return `${"#".repeat(Number(type.at(-1)))} ${lines.join(" ")}`;
      case "quote":
        return MarkdownWriter.#quoted(lines.join(kHardBreak));
      case "bullet-list":
        return lines.map((line) => `- ${line}`).join("\n");
      case "ordered-list":
        return lines.map((line, index) => `${index + 1}. ${line}`).join("\n");
    }
  }

  static #node(
    node: Node
  ): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return MarkdownWriter.text(node.textContent ?? "");
    }
    if (!(node instanceof Element)) {
      return "";
    }

    const mark = kMarks[node.tagName];
    if (mark !== undefined) {
      const content = MarkdownWriter.inline(node.childNodes);
      const inner = content.trim();
      if (inner === "") {
        return content;
      }
      const start = content.indexOf(inner);

      return `${content.slice(0, start)}${mark}${inner}${mark}${content.slice(start + inner.length)}`;
    }

    switch (node.tagName) {
      case "BR":
        return kHardBreak;
      case "CODE": {
        const text = node.textContent ?? "";
        if (text === "") {
          return "";
        }
        const longest = Math.max(0, ...Array.from(text.matchAll(/`+/g), ([run]) => run.length));
        const fence = "`".repeat(longest + 1);
        const padding = text.startsWith("`") || text.endsWith("`") ? " " : "";

        return `${fence}${padding}${text}${padding}${fence}`;
      }
      case "A": {
        const content = MarkdownWriter.inline(node.childNodes);
        const href = node.getAttribute("href") ?? "";

        return href === "" ?
          content :
          `[${content}](${MarkdownWriter.#destination(href)}${MarkdownWriter.#title(node)})`;
      }
      case "IMG": {
        const alt = MarkdownWriter.text(node.getAttribute("alt") ?? "");
        const src = node.getAttribute("src") ?? "";

        return `![${alt}](${MarkdownWriter.#destination(src)}${MarkdownWriter.#title(node)})`;
      }
      case "INPUT":
        return "";
      case "DIV":
      case "P":
        return `${node.previousSibling === null ? "" : kHardBreak}${MarkdownWriter.inline(node.childNodes)}`;
      default:
        return MarkdownWriter.inline(node.childNodes);
    }
  }

  static #destination(
    url: string
  ): string {
    return /[\s()<>]/.test(url) ? `<${url.replace(/[<>]/g, encodeURIComponent)}>` : url;
  }

  static #title(
    element: Element
  ): string {
    const value = element.getAttribute("title");

    return value === null || value === "" ? "" : ` "${value.replace(/["\\]/g, "\\$&")}"`;
  }

  static #quoted(
    markdown: string
  ): string {
    return markdown
      .split("\n")
      .map((line) => (line === "" ? ">" : `> ${line}`))
      .join("\n");
  }

  static #lines(
    element: Element
  ): string[] {
    switch (element.tagName) {
      case "UL":
      case "OL":
        return Array.from(element.children, (item) => MarkdownWriter.inline(
          Array.from(item.childNodes).filter(
            (node) => !(node instanceof Element) || (node.tagName !== "UL" && node.tagName !== "OL")
          )
        ).trim());
      case "BLOCKQUOTE":
        return Array.from(element.children, (child) => MarkdownWriter.inline(child.childNodes));
      default:
        return MarkdownWriter.inline(element.childNodes).split(kHardBreak);
    }
  }

  static #list(
    list: Element,
    indent: string,
    bullet: string
  ): string {
    const ordered = list.tagName === "OL";
    const start = Number(list.getAttribute("start") ?? 1);
    const items = Array.from(list.children).filter((child) => child.tagName === "LI");
    const loose = items.some((item) => Array.from(item.children).some((child) => child.tagName === "P"));

    return items.map((item, index) => {
      const marker = ordered ? `${start + index}. ` : `${bullet} `;

      return `${indent}${marker}${MarkdownWriter.#item(item, indent + " ".repeat(marker.length), bullet)}`;
    }).join(loose ? "\n\n" : "\n");
  }

  static #item(
    item: Element,
    indent: string,
    bullet: string
  ): string {
    const parts: string[] = [];
    let inline: Node[] = [];
    function flush(): void {
      const text = MarkdownWriter.inline(inline).trim();
      if (text !== "") {
        parts.push(text.replaceAll("\n", `\n${indent}`));
      }
      inline = [];
    }

    for (const node of item.childNodes) {
      if (node instanceof Element && (node.tagName === "UL" || node.tagName === "OL")) {
        flush();
        parts.push(`\n${MarkdownWriter.#list(node, indent, bullet)}`);
      }
      else if (node instanceof Element && node.tagName === "P") {
        flush();
        parts.push(MarkdownWriter.inline(node.childNodes).replaceAll("\n", `\n${indent}`));
      }
      else {
        inline.push(node);
      }
    }
    flush();

    const checkbox = item.querySelector(":scope > input[type=checkbox]");
    const task = checkbox === null ? "" : `[${checkbox.hasAttribute("checked") ? "x" : " "}] `;

    return task + parts
      .map((part, index) => (index === 0 || part.startsWith("\n") ? part : `\n\n${indent}${part}`))
      .join("");
  }
}
