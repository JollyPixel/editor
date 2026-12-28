// CONSTANTS
export const PLAY_PAGE_DIR = "play";
export const PLAYER_PAGE_FILE = "index.html";
export const PLAY_PAGE_PATH = `${PLAY_PAGE_DIR}/${PLAYER_PAGE_FILE}`;
export const PLAY_PAGE_PATHNAMES: ReadonlySet<string> = new Set([
  `/${PLAY_PAGE_DIR}/`,
  `/${PLAY_PAGE_PATH}`
]);
export const PLAY_WORKER_FILE = "sw.js";
export const PLAY_WORKER_PATH = `${PLAY_PAGE_DIR}/${PLAY_WORKER_FILE}`;
