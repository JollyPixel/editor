// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ArticleTransaction } from "#src/panes/markdown/editing/ArticleTransaction.ts";
import { MarkdownEdit } from "#src/panes/markdown/blocks/MarkdownEdit.ts";

function transactionOn(
  html: string
) {
  const article = document.createElement("article");
  article.innerHTML = html;
  const committed: string[] = [];
  let written = "";

  return {
    article,
    committed,
    transaction: new ArticleTransaction({
      article,
      blocks: {
        absorb: () => {
          const edit = MarkdownEdit.between(written, article.innerHTML);
          written = article.innerHTML;

          return edit;
        }
      },
      selection: {
        keepThrough: (change) => change()
      },
      committed: () => committed.push(article.innerHTML)
    })
  };
}

describe("ArticleTransaction", () => {
  test("commits once, however many inputs the change fires", () => {
    const { article, committed, transaction } = transactionOn("");

    transaction.run(() => {
      for (const text of ["one", "two"]) {
        const line = document.createElement("p");
        line.textContent = text;
        article.append(line);
        transaction.commit();
        transaction.commitComposing();
      }
    });

    assert.deepEqual(committed, ["<p>one</p><p>two</p>"]);
  });

  test("cleans up what the browser left before writing it", () => {
    const { committed, transaction } = transactionOn(
      "<p>a<font>b</font></p>loose<b>text</b> <pre><code>c\n</code>d</pre> <div>e</div>"
    );

    transaction.commit();

    assert.deepEqual(committed, [
      "<p>ab</p><p>loose<b>text</b></p><pre><code>c\nd\n</code></pre><p>e</p>"
    ]);
  });

  test("leaves the elements alone while a composition runs", () => {
    const html = "<p>a<font>b</font></p>";
    const { committed, transaction } = transactionOn(html);

    transaction.commitComposing();

    assert.deepEqual(committed, [html]);
  });

  test("a replacement is known as one while it runs, and commits nothing", () => {
    const { committed, transaction } = transactionOn("<p>a</p>");
    let replacing = false;

    transaction.replace(() => {
      replacing = transaction.replacing;
    });

    assert.deepEqual([replacing, transaction.replacing, committed], [true, false, []]);
  });

  test("commits again after a change that failed", () => {
    const { committed, transaction } = transactionOn("<p>a</p>");

    assert.throws(() => transaction.run(() => {
      throw new Error("failed");
    }), /failed/);
    transaction.commit();

    assert.deepEqual(committed, ["<p>a</p>"]);
  });
});
