// Import Internal Dependencies
import type { Whereabouts } from "../../catalog/Whereabouts.ts";
import { HOME_TAB_ID } from "../../tabs/EditorTabs.ts";
import {
  DEBUG_TAB_ID,
  DOCS_TAB_ID,
  SETTINGS_TAB_ID,
  placeLabel
} from "../studioPages.ts";

// CONSTANTS
const kFollowedPlaces: ReadonlySet<string> = new Set([
  HOME_TAB_ID,
  SETTINGS_TAB_ID,
  DOCS_TAB_ID,
  DEBUG_TAB_ID
]);

export interface AssetDestination {
  type: "asset";
  assetId: string;
  driverId: string;
}

export interface PlaceDestination {
  type: "place";
  placeId: string;
  section: string | null;
}

export interface NoDestination {
  type: "elsewhere" | "no-access";
}

export type Destination =
  | AssetDestination
  | PlaceDestination
  | NoDestination;

export function destinationToward(
  driver: Whereabouts,
  canOpen: (assetId: string) => boolean
): Destination {
  const { active, place, section, personId } = driver;
  if (active !== null) {
    return canOpen(active) ?
      {
        type: "asset",
        assetId: active,
        driverId: personId
      } :
      { type: "no-access" };
  }

  return place !== null && kFollowedPlaces.has(place) ?
    {
      type: "place",
      placeId: place,
      section
    } :
    { type: "elsewhere" };
}

export function playingAt(
  destination: Destination
): boolean {
  return destination.type === "place" && destination.placeId === DEBUG_TAB_ID;
}

export function destinationStatus(
  destination: Destination,
  viewUnsynced: (assetId: string) => boolean
): string | null {
  switch (destination.type) {
    case "asset":
      return viewUnsynced(destination.assetId) ?
        "view not synced in this editor" :
        null;
    case "place":
      return playingAt(destination) ?
        "playing" :
        `on ${placeLabel(destination.placeId) ?? "another page"}`;
    case "no-access":
      return "in an asset you can't open";
    case "elsewhere":
      return "away from the editors";
  }
}
