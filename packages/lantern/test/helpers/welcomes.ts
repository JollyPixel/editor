// Import Internal Dependencies
import {
  Welcome,
  type Tour,
  type WelcomeOptions,
  type WelcomePathOptions
} from "#src/index.ts";

export function path(
  id: string,
  tours: readonly Tour[] = [],
  options: Partial<WelcomePathOptions> = {}
): WelcomePathOptions {
  return {
    id,
    title: id,
    body: "",
    tours,
    ...options
  };
}

export function welcome(
  paths: readonly WelcomePathOptions[] = [path("explore"), path("course")],
  options: Partial<WelcomeOptions> = {}
): Welcome {
  return new Welcome({
    id: "test.welcome",
    version: 1,
    title: "Welcome",
    body: "",
    paths,
    ...options
  });
}
