// CONSTANTS
export const DESKTOP_FRAME_KEY = "jollyPixelDesktopFrame";

export interface DesktopFrameItem {
  id: string;
  label: string;
}

export type DesktopFrameEntry = DesktopFrameItem | "separator";

export interface DesktopFrame {
  icon?: string;
  menu(): Promise<DesktopFrameEntry[]>;
  run(id: string): Promise<void>;
}

declare global {
  interface Window {
    [DESKTOP_FRAME_KEY]?: DesktopFrame;
  }
}
