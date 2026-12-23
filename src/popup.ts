import { loadSettings, onSettingsChange, saveSettings, type Settings } from "./settings";

/** Slider steps, slowest first. 0 means no limit. */
const RATES = [0.5, 1, 2, 3, 4, 6, 10, 0];

const inputs = [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[name]")];

function describe(name: string, settings: Settings): string {
  if (name === "rate") {
    if (settings.rate === 0) return "No limit";
    if (settings.rate === 0.5) return "1 message every 2 seconds";
    return `Up to ${settings.rate} per second`;
  }
  return `${settings[name as keyof Settings]} px`;
}

function render(settings: Settings): void {
  for (const input of inputs) {
    if (input === document.activeElement && input.type === "text") continue;
    const value = settings[input.name as keyof Settings];
    if (input.name === "rate") input.value = String(Math.max(0, RATES.indexOf(settings.rate)));
    else if (input.name === "highlights") input.value = settings.highlights.join(", ");
    else if (input instanceof HTMLInputElement && input.type === "checkbox") input.checked = Boolean(value);
    else input.value = String(value);
  }
  for (const output of document.querySelectorAll("output")) {
    output.textContent = describe(output.htmlFor.value, settings);
  }
}

function read(input: HTMLInputElement | HTMLSelectElement): unknown {
  if (input.name === "rate") return RATES[Number(input.value)];
  if (input.name === "highlights") return input.value.split(",").map((w) => w.trim()).filter(Boolean);
  if (input instanceof HTMLInputElement && input.type === "checkbox") return input.checked;
  if (input.type === "range") return Number(input.value);
  return input.value;
}

for (const input of inputs) {
  // "change" fires once a slider is released, which keeps us under Chrome's sync write limit.
  input.addEventListener("change", () => void saveSettings({ [input.name]: read(input) }));
  input.addEventListener("input", async () => {
    if (input.type === "range") {
      const preview = { ...(await loadSettings()), [input.name]: read(input) } as Settings;
      document.querySelector(`output[for="${input.name}"]`)!.textContent = describe(input.name, preview);
    }
  });
}
document.querySelector("form")!.addEventListener("submit", (e) => e.preventDefault());

void loadSettings().then(render);
onSettingsChange(render);
