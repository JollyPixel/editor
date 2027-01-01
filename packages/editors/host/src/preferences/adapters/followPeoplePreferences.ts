// Import Third-party Dependencies
import type { Preferences } from "@jolly-pixel/preferences";
import { PeopleFilter } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { PEOPLE_PREFERENCES } from "../hostPreferences.ts";

export function followPeoplePreferences(
  preferences: Preferences,
  people = PeopleFilter.page
): () => void {
  people.shown = preferences.values(PEOPLE_PREFERENCES).shown;

  return preferences.watch(PEOPLE_PREFERENCES, ({ shown }) => {
    people.shown = shown;
  });
}
