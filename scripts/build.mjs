import { cp, mkdir, rm, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const source = resolve(root, "public");
const output = resolve(root, "dist");
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, output, { recursive: true });
const config = await readFile(resolve(output, "config.js"), "utf8");
if (!config.includes("starsaju-samju-1.0.0")) throw new Error("엔진 버전이 빌드 설정에 없습니다.");
console.log("StarSaju dist build complete: 0.1.0");
