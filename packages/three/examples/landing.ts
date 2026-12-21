// Import Internal Dependencies
import { EXAMPLE_GROUPS } from "./shared/manifest.ts";

const container = document.querySelector("#examples");
if (container === null) {
  throw new Error("The examples landing page has no #examples container.");
}

for (const [group, examples] of Object.entries(EXAMPLE_GROUPS)) {
  const heading = document.createElement("h2");
  heading.textContent = group;

  const list = document.createElement("ul");
  for (const [label, path] of Object.entries(examples)) {
    const pathElt = document.createElement("span");
    pathElt.textContent = path;

    const link = document.createElement("a");
    link.href = path;
    link.append(label, pathElt);

    const item = document.createElement("li");
    item.append(link);
    list.append(item);
  }

  const section = document.createElement("section");
  section.append(heading, list);
  container.append(section);
}
