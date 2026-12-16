// Import Internal Dependencies
import { HEADING_TAGS } from "./blockTags.ts";

// CONSTANTS
const kHardBreak = "\\\n";
const kAlwaysEscaped = /[\\`*[\]<~]/g;
const kWordUnderscore = /(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu;
const kLineStartMarker = /^(\s*)(#{1,6}(?=\s|$)|>|[-+](?=\s|$)|[-=]{2,}(?=\s*$)|\d+(?=[.)](?:\s|$)))/gm;
const kEntity = /&(?=#\d+;|#x[\da-f]+;|[a-z][\da-z]*;)/gi;
const kClosingHashes = /(?<=\s)#+$/;
const kNoBreakSpace = /\u00A0/g;
const kHeading = /^H([1-6])$/;
const kListItemMarker = /^\s*([-+*]|\d+[.)])/;
const kUnwritable = [
  "pre",
  "table",
  "hr",
  ...["BLOCKQUOTE", ...HEADING_TAGS].map((tag) => `li ${tag.toLowerCase()}`)
].join(", ");
const kPassedThrough = new Set([
  "ABBR",
  "BDO",
  "CITE",
  "DFN",
  "INS",
  "KBD",
  "MARK",
  "Q",
  "SAMP",
  "SMALL",
  "SUB",
  "SUP",
  "U",
  "VAR"
]);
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
      .replace(kEntity, "\\&")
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
    let mark: string | undefined;
    let marked = "";
    for (const node of nodes) {
      const next = kMarks[node.nodeName];
      if (next !== mark) {
        markdown += MarkdownWriter.#marked(mark, marked);
        mark = next;
        marked = "";
      }
      if (next === undefined) {
        markdown += MarkdownWriter.#node(node);
      }
      else {
        marked += MarkdownWriter.inline(node.childNodes);
      }
    }

    return markdown + MarkdownWriter.#marked(mark, marked);
  }

  static block(
    element: Element,
    original = ""
  ): string {
    const heading = kHeading.exec(element.tagName);
    if (heading !== null) {
      const line = MarkdownWriter.#line(element.childNodes)
        .replaceAll(kHardBreak, " ")
        .replaceAll("\n", " ")
        .replace(kClosingHashes, "\\$&");

      return `${"#".repeat(Number(heading[1]))} ${line}`.trimEnd();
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
            blocks.push(MarkdownWriter.#line([child]));
          }
        }

        return blocks
          .filter((block) => block !== "")
          .join("\n\n")
          .split("\n")
          .map((line) => (line === "" ? ">" : `> ${line}`))
          .join("\n");
      }
      default:
        return MarkdownWriter.#line(element.childNodes);
    }
  }

  static #line(
    nodes: Iterable<Node>
  ): string {
    let markdown = MarkdownWriter.inline(nodes).trimStart();
    while (markdown.endsWith(kHardBreak)) {
      markdown = markdown.slice(0, -kHardBreak.length);
    }

    return markdown.trimEnd();
  }

  static #marked(
    mark: string | undefined,
    content: string
  ): string {
    const inner = content.trim();
    if (mark === undefined || inner === "") {
      return content;
    }
    const start = content.indexOf(inner);

    return `${content.slice(0, start)}${mark}${inner}${mark}${content.slice(start + inner.length)}`;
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
      case "P": {
        const content = MarkdownWriter.inline(node.childNodes);

        return node.previousSibling === null ? content : `${kHardBreak}${content}`;
      }
      default: {
        const content = MarkdownWriter.inline(node.childNodes);
        const tag = node.tagName.toLowerCase();

        return kPassedThrough.has(node.tagName) ? `<${tag}>${content}</${tag}>` : content;
      }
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
      const content = MarkdownWriter.#item(item, indent + " ".repeat(marker.length), bullet);

      return `${indent}${marker}${content}`.trimEnd();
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
      const text = MarkdownWriter.#line(inline);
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
        parts.push(MarkdownWriter.#line(node.childNodes).replaceAll("\n", `\n${indent}`));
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
