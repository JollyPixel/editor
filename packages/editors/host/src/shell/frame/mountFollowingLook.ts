// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/ui/network";

// CONSTANTS
const kFollowingAttribute = "data-following";
const kFollowingStyle = `
  :root[${kFollowingAttribute}] {
    --jolly-rail-opacity: 0.6;
  }
  :root[${kFollowingAttribute}] jolly-editor-toolbar,
  :root[${kFollowingAttribute}] jolly-dock {
    opacity: 0.6;
    --jolly-rail-opacity: 1;
  }
`;

export function mountFollowingLook(
  follow: PeerFollow = PeerFollow.page
): () => void {
  const style = document.createElement("style");
  style.textContent = kFollowingStyle;
  document.head.append(style);
  const watching = new AbortController();
  follow.watch((personId) => {
    document.documentElement.toggleAttribute(
      kFollowingAttribute,
      personId !== null
    );
  }, watching.signal);

  return () => {
    watching.abort();
    document.documentElement.removeAttribute(kFollowingAttribute);
    style.remove();
  };
}
