import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { selectPortraits, readPortraitInputs, preparedFilename } from "./portrait-manifest.mjs";

const [people, audit, approvals] = await readPortraitInputs();
selectPortraits(people, audit, approvals);
if (!approvals.length) {
  console.log("No approved portraits to prepare.");
  process.exit(0);
}

// Sharp is used only for the offline preparation of approved assets.
const { default: sharp } = await import("sharp");
const destination = new URL("../data/portrait-assets/", import.meta.url);
await mkdir(destination, { recursive: true });
for (const approval of approvals) {
  const { id, file, sha1, crop } = approval;
  const imageUrl = audit.files[file].originalUrl;
  if (!/^https:\/\/upload\.wikimedia\.org\//i.test(imageUrl)) throw new Error("Unexpected media host: " + id);
  const response = await fetch(imageUrl, {
    redirect: "error",
    headers: { "User-Agent": "StarSajuPortraitAudit/0.1.1 (https://github.com/skbmkt24-dev/starsaju)" },
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error("Commons download failed: " + id + " HTTP " + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  const digest = createHash("sha1").update(bytes).digest("hex");
  if (sha1 !== digest && sha1 !== BigInt("0x" + digest).toString(36).padStart(31, "0")) {
    throw new Error("Commons file revision changed: " + id);
  }
  for (const width of [240, 480]) {
    await sharp(bytes).extract(crop).resize(width, width * 4 / 3).webp({ quality: 82 })
      .toFile(fileURLToPath(new URL(preparedFilename(approval, width), destination)));
  }
}
