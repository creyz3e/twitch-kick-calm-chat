import { context } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";

await rm("dist", { recursive: true, force: true });
await mkdir("dist/fonts", { recursive: true });
await cp("static", "dist", { recursive: true });
for (const family of ["atkinson-hyperlegible", "opendyslexic"]) {
  const from = `node_modules/@fontsource/${family}`;
  for (const weight of [400, 700]) {
    await cp(`${from}/files/${family}-latin-${weight}-normal.woff2`, `dist/fonts/${family}-${weight}.woff2`);
  }
  await cp(`${from}/LICENSE`, `dist/fonts/${family}-LICENSE.txt`);
}

const build = await context({
  entryPoints: ["src/content.ts", "src/popup.ts", "src/background.ts"],
  bundle: true,
  outdir: "dist",
  format: "iife",
  target: "chrome123",
  loader: { ".css": "text" },
  logLevel: "info",
});
if (process.argv.includes("--watch")) await build.watch();
else {
  await build.rebuild();
  await build.dispose();
}
