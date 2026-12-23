import { loadSettings, saveSettings } from "./settings";

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle") return;
  const { enabled } = await loadSettings();
  await saveSettings({ enabled: !enabled });
});
