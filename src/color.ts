export type Rgb = [number, number, number];

export function parseColor(value: string): Rgb | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim())?.[1];
  if (hex) return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(value.trim());
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

function luminance([r, g, b]: Rgb): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Mixes a name colour towards white or black until it is readable on the background. */
export function readableColor(value: string, background: Rgb, target = 4.5): string {
  const color = parseColor(value);
  if (!color) return "";
  const end = luminance(background) < 0.18 ? 255 : 0;
  let mixed = color;
  for (let step = 1; step <= 20 && contrast(mixed, background) < target; step++) {
    mixed = color.map((c) => Math.round(c + ((end - c) * step) / 20)) as Rgb;
  }
  return `rgb(${mixed.join(", ")})`;
}
