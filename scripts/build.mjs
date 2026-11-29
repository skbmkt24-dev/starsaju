import { cp, mkdir, rm, readFile, copyFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { selectPortraits, readPortraitInputs, preparedFilename } from "./portrait-manifest.mjs";

const root = resolve(import.meta.dirname, "..");
const source = resolve(root, "public");
const output = resolve(root, "dist");
const portraitInputs = await readPortraitInputs();
const portraits = selectPortraits(...portraitInputs);
const approvals = portraitInputs[2];
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, output, { recursive: true });
await writeFile(resolve(output, "data/portraits.json"), JSON.stringify(portraits));
if (Object.keys(portraits).length) {
  await mkdir(resolve(output, "portraits"));
  const { default: sharp } = await import("sharp");
  for (const approval of approvals) {
    for (const width of [240, 480]) {
      const prepared = resolve(root, "data/portrait-assets", preparedFilename(approval, width));
      const metadata = await sharp(prepared).metadata();
      if (metadata.format !== "webp" || metadata.width !== width || metadata.height !== width * 4 / 3) {
        throw new Error("Unexpected prepared portrait format or dimensions: " + approval.id);
      }
      await copyFile(prepared, resolve(output, "portraits", approval.id + "-" + width + ".webp"));
    }
  }
}
const config = await readFile(resolve(output, "config.js"), "utf8");
if (!config.includes("starsaju-samju-1.0.0")) throw new Error("엔진 버전이 빌드 설정에 없습니다.");
console.log("StarSaju dist build complete: 0.1.1");
