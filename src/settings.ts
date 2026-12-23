export type EmoteMode = "hover" | "still" | "animated" | "text";
export type FontChoice = "site" | "atkinson" | "opendyslexic";
export type ThemeChoice = "auto" | "dark" | "light" | "contrast";

export interface Settings {
  enabled: boolean;
  emotes: EmoteMode;
  /** Messages per second. 0 means no limit. */
  rate: number;
  fold: boolean;
  font: FontChoice;
  fontSize: number;
  spacing: number;
  theme: ThemeChoice;
  badges: boolean;
  timestamps: boolean;
  /** Let screen readers read new messages aloud as they appear. */
  announce: boolean;
  /** Names or words that are marked and never folded or skipped. */
  highlights: string[];
}

export const DEFAULTS: Settings = {
  enabled: true,
  emotes: "hover",
  rate: 3,
  fold: true,
  font: "atkinson",
  fontSize: 15,
  spacing: 5,
  theme: "auto",
  badges: true,
  timestamps: false,
  announce: false,
  highlights: [],
};

export async function loadSettings(): Promise<Settings> {
  return { ...DEFAULTS, ...(await chrome.storage.sync.get(DEFAULTS as unknown as Record<string, unknown>)) } as Settings;
}

export function saveSettings(change: Partial<Settings>): Promise<void> {
  return chrome.storage.sync.set(change);
}

export function onSettingsChange(listener: (settings: Settings) => void): void {
  chrome.storage.onChanged.addListener((_changes, area) => {
    if (area === "sync") void loadSettings().then(listener);
  });
}
