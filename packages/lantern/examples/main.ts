// Import Third-party Dependencies
import {
  LocalStorageAdapter
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/pane";
import "@jolly-pixel/ui/elements/pane-group";
import "@jolly-pixel/ui/elements/scope";
import {
  Lantern,
  Tour,
  Welcome
} from "@jolly-pixel/lantern";
import "@jolly-pixel/lantern/element";

// Import Internal Dependencies
import lanternUrl from "./lantern.svg";

class DemoToolbar extends HTMLElement {
  constructor() {
    super();

    const shadow = this.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host { display: flex; gap: 8px; padding: 8px 16px; }
      </style>
      <jolly-button>Open</jolly-button>
      <jolly-button data-tour="save">Save</jolly-button>
    `;
  }
}
customElements.define("demo-toolbar", DemoToolbar);

const lanternElement = document.querySelector("jolly-lantern");
const welcomeElement = document.querySelector("jolly-lantern-welcome");
const viewport = document.querySelector<HTMLElement>("#viewport");
const clicks = document.querySelector("#clicks");
const pane = document.querySelector<HTMLElement>("#pane");
const dock = document.querySelector("jolly-pane-group");
const startButton = document.querySelector("#start");
const welcomeButton = document.querySelector("#welcome");
if (
  lanternElement === null ||
  welcomeElement === null ||
  viewport === null ||
  clicks === null ||
  pane === null ||
  dock === null ||
  startButton === null ||
  welcomeButton === null
) {
  throw new Error("The lantern example page is missing one of its elements.");
}

let clickCount = 0;
viewport.addEventListener("click", () => {
  clickCount++;
  clicks.textContent = String(clickCount);
});

const lantern = new Lantern({
  storage: new LocalStorageAdapter(),
  autoStart: !navigator.webdriver,
  present: (run) => {
    lanternElement.run = run;
  },
  presentWelcome: (welcome, signal) => welcomeElement.ask(welcome, signal)
});

const more = new Tour({
  id: "example.more",
  version: 1,
  title: "More tours",
  steps: [
    {
      id: "chained",
      title: "Chained tour",
      body: "The previous tour offered this one on its last step, because both belong to the chosen course."
    }
  ]
});

const basics = new Tour({
  id: "example.basics",
  version: 1,
  title: "Lantern example",
  steps: [
    {
      id: "welcome",
      title: "Welcome",
      body: "This page shows every kind of step.\n\nUse `→` and `←` to move, `Esc` to leave.",
      image: {
        src: lanternUrl,
        alt: "A lantern glowing in the dark",
        width: 320,
        height: 120
      }
    },
    {
      id: "save",
      target: ["demo-toolbar", "[data-tour=save]"],
      title: "Save",
      body: "This button lives inside the toolbar's shadow root."
    },
    {
      id: "pane",
      target: ["#pane"],
      side: "right",
      title: "Blocks",
      body: "The pane is highlighted while this step shows.",
      enter: () => {
        pane.toggleAttribute("data-highlighted", true);

        return () => pane.removeAttribute("data-highlighted");
      }
    },
    {
      id: "docked",
      target: ["jolly-pane[key=layers]"],
      side: "left",
      title: "Docked pane",
      body: "A pane against the screen edge is outlined exactly, its tab included.",
      enter: () => {
        dock.active = "layers";
      }
    },
    {
      id: "edge",
      target: ["#edge"],
      side: "right",
      title: "Near the edge",
      body: "The card asked for the right side and flipped to fit."
    },
    {
      id: "click",
      target: ["#viewport"],
      side: "above",
      title: "Click the viewport",
      body: "The tour goes on once you click inside the outlined area.",
      until: ({ signal }) => new Promise((resolve) => {
        viewport.addEventListener("click", () => resolve(), {
          once: true,
          signal
        });
      })
    },
    {
      id: "missing",
      target: ["#missing"],
      title: "Missing target",
      body: "No element matches this step, so the card is centred."
    }
  ]
});

const welcome = new Welcome({
  id: "example.welcome",
  version: 1,
  title: "Welcome to the Lantern example",
  body: "This page is a small editor with a toolbar, a pane, a dock and a viewport.\n\n" +
    "How do you want to start?",
  recommended: "full",
  paths: [
    {
      id: "explore",
      title: "Explore on my own",
      body: "No tours. Start one later with the button at the bottom.",
      tours: []
    },
    {
      id: "quick",
      title: "Quick start",
      effort: "1 minute",
      body: "One tour of every kind of step.",
      tours: [basics]
    },
    {
      id: "full",
      title: "Full course",
      effort: "2 tours",
      body: "Every step, then a second tour offered on the last step.",
      tours: [basics, more]
    }
  ]
});

lantern.register(basics);
lantern.register(more);
lantern.greet(welcome);
startButton.addEventListener("click", () => {
  lantern.start(basics);
});
welcomeButton.addEventListener("click", () => {
  void lantern.showWelcome();
});
