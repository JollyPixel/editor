// Import Third-party Dependencies
import {
  Lantern,
  Tour,
  Welcome
} from "@jolly-pixel/lantern";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

export function tour(
  id: string
): Tour {
  return new Tour({
    id,
    version: 1,
    title: `Tour ${id}`,
    steps: [
      {
        id: "first",
        title: "First",
        body: ""
      }
    ]
  });
}

export function welcome(): Welcome {
  return new Welcome({
    id: "editor.welcome",
    version: 1,
    title: "Welcome",
    body: "",
    paths: [
      {
        id: "quick",
        title: "Quick",
        body: "",
        tours: [tour("basics")]
      }
    ]
  });
}

export function createLantern(
  ...tours: Tour[]
) {
  const shown: string[] = [];
  const lantern = new Lantern({
    storage: new MemoryStorageAdapter(),
    autoStart: false,
    presentWelcome: ({ id }) => {
      shown.push(id);

      return Promise.resolve(null);
    }
  });
  for (const registered of tours) {
    lantern.register(registered);
  }

  return {
    lantern,
    shown
  };
}
