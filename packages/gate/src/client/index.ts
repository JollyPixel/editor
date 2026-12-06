// Import Third-party Dependencies
import "@jolly-pixel/ui/elements/scope";

// Import Internal Dependencies
import {
  PAGE_CONTENT_ELEMENT_ID,
  type PageContent
} from "../pages/PageContent.ts";
import "./GatePage.ts";

async function readContent(): Promise<PageContent> {
  const element = document.getElementById(PAGE_CONTENT_ELEMENT_ID);
  if (element !== null) {
    return JSON.parse(element.textContent);
  }
  if (import.meta.env.DEV) {
    const { previewContent } = await import("./preview/preview.ts");

    return previewContent(new URL(location.href));
  }
  throw new Error(`The page has no #${PAGE_CONTENT_ELEMENT_ID} element`);
}

const page = document.querySelector("gate-page");
if (page !== null) {
  page.content = await readContent();
}
