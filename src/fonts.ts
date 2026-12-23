import type { FontChoice } from "./settings";

const FONTS: Partial<Record<FontChoice, [family: string, file: string]>> = {
  atkinson: ["Calm Atkinson", "atkinson-hyperlegible"],
  opendyslexic: ["Calm OpenDyslexic", "opendyslexic"],
};
const loaded = new Set<FontChoice>();

/** Loads bytes rather than a URL, because site security rules block fonts from extensions. */
export async function loadFont(choice: FontChoice): Promise<void> {
  const font = FONTS[choice];
  if (!font || loaded.has(choice)) return;
  loaded.add(choice);
  const [family, file] = font;
  await Promise.all(
    ["400", "700"].map(async (weight) => {
      const response = await fetch(chrome.runtime.getURL(`fonts/${file}-${weight}.woff2`));
      document.fonts.add(await new FontFace(family, await response.arrayBuffer(), { weight }).load());
    }),
  ).catch((error) => {
    loaded.delete(choice);
    console.warn("Calm Chat could not load a font", error);
  });
}
