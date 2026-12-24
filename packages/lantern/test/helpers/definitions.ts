// Import Internal Dependencies
import {
  Tour,
  Welcome,
  type TourOptions,
  type TourStepOptions,
  type WelcomeOptions,
  type WelcomePathOptions
} from "#src/index.ts";

export function fail(): never {
  throw new Error("lost");
}

export function step(
  id: string,
  options: Partial<TourStepOptions> = {}
): TourStepOptions {
  return {
    id,
    title: id,
    body: "",
    ...options
  };
}

export function tour(
  steps: readonly TourStepOptions[] = [step("one"), step("two"), step("three")],
  options: Partial<TourOptions> = {}
): Tour {
  return new Tour({
    id: "test.tour",
    version: 1,
    title: "Test tour",
    steps,
    ...options
  });
}

export function path(
  id: string,
  tours: readonly Tour[] = [],
  options: Partial<WelcomePathOptions> = {}
): WelcomePathOptions {
  return {
    ...step(id),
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
