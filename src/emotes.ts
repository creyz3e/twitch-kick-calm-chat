import type { EmoteMode } from "./settings";

const frames = new Map<string, Promise<HTMLCanvasElement>>();
const MAX_FRAMES = 400;

/** Draws the first frame of an image. Works for any provider and any format. */
function firstFrame(src: string): Promise<HTMLCanvasElement> {
  let frame = frames.get(src);
  if (!frame) {
    frame = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || 56;
        canvas.height = img.naturalHeight || 56;
        canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas);
      };
      img.onerror = reject;
      img.src = src;
    });
    frame.catch(() => frames.delete(src));
    frames.set(src, frame);
    if (frames.size > MAX_FRAMES) frames.delete(frames.keys().next().value!);
  }
  return frame;
}

export function still(src: string, onError: () => void): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  firstFrame(src).then((frame) => {
    canvas.width = frame.width;
    canvas.height = frame.height;
    canvas.getContext("2d")!.drawImage(frame, 0, 0);
  }, onError);
  return canvas;
}

export function renderEmote(name: string, src: string, mode: EmoteMode): HTMLElement {
  const box = document.createElement("span");
  box.className = "emote";
  if (mode === "text") {
    box.classList.add("as-text");
    box.textContent = name;
    return box;
  }
  box.title = name;
  if (mode === "animated") {
    box.append(moving(name, src));
    return box;
  }

  const canvas = still(src, () => {
    box.classList.add("as-text");
    box.textContent = name;
  });
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", name);
  box.append(canvas);

  if (mode === "hover") {
    box.addEventListener("pointerenter", () => {
      if (canvas.isConnected) canvas.replaceWith(moving(name, src));
    });
    box.addEventListener("pointerleave", () => box.querySelector("img")?.replaceWith(canvas));
  }
  return box;
}

function moving(name: string, src: string): HTMLImageElement {
  const img = document.createElement("img");
  img.src = src;
  img.alt = name;
  return img;
}
