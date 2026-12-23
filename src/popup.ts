import { Preview } from "./preview";
import { loadSettings, onSettingsChange, saveSettings, type Settings } from "./settings";

/** Slider steps, slowest first. 0 means no limit. */
const RATES = [0.5, 1, 2, 3, 4, 6, 10, 0];

const inputs = [...document.querySelectorAll<HTMLInputElement>("input[name]")];
let settings: Settings;
let preview: Preview;

function describe(name: string): string {
  if (name === "rate") {
    if (settings.rate === 0) return "No limit";
    if (settings.rate === 0.5) return "1 message every 2 seconds";
    return `Up to ${settings.rate} per second`;
  }
  return `${settings[name as keyof Settings]} px`;
}

function render(): void {
  for (const input of inputs) {
    const value = settings[input.name as keyof Settings];
    if (input.type === "checkbox") input.checked = Boolean(value);
    else if (input.type === "radio") input.checked = input.value === value;
    else if (input.name === "rate") input.value = String(Math.max(0, RATES.indexOf(settings.rate)));
    else if (input.name !== "highlights") input.value = String(value);
    else if (input !== document.activeElement) input.value = settings.highlights.join(", ");
  }
  for (const output of document.querySelectorAll("output")) output.textContent = describe(output.htmlFor.value);
  preview.apply(settings);
}

function read(input: HTMLInputElement): unknown {
  if (input.name === "rate") return RATES[Number(input.value)];
  if (input.name === "highlights") return input.value.split(",").map((w) => w.trim()).filter(Boolean);
  if (input.type === "checkbox") return input.checked;
  return input.type === "range" ? Number(input.value) : input.value;
}

function start(loaded: Settings): void {
  settings = loaded;
  preview = new Preview(document.querySelector<HTMLElement>("#preview")!, settings);
  render();
  onSettingsChange((next) => {
    settings = next;
    render();
  });
  for (const input of inputs) {
    // "input" updates the preview straight away. "change" fires once a slider is
    // released, which keeps us under Chrome's limit on saves.
    input.addEventListener("input", () => {
      settings = { ...settings, [input.name]: read(input) };
      render();
    });
    input.addEventListener("change", () => void saveSettings({ [input.name]: read(input) }));
  }
}

if (navigator.platform.startsWith("Mac")) document.querySelector("#alt")!.textContent = "Option";
document.querySelector("form")!.addEventListener("submit", (e) => e.preventDefault());
void loadSettings().then(start);
