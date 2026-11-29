import { readFile } from "node:fs/promises";

export function selectPortraits(people, audit, approvals) {
  const ids = new Set(people.map((person) => person.id));
  const reviewed = new Map(audit.people.map((person) => [person.id, person]));
  if (reviewed.size !== ids.size || audit.people.length !== ids.size || [...ids].some((id) => !reviewed.has(id))) {
    throw new Error("Portrait audit must cover the complete celebrity dataset.");
  }
  const manifest = {};
  for (const entry of approvals) {
    const { id, file, sha1, attribution, permissionRef, personalityRights, approvedUses, crop, visualReview } = entry;
    const candidate = audit.files[file];
    const eligible = ids.has(id) && reviewed.get(id).files.includes(file) && candidate?.status === "available"
      && candidate.copyrightCommercialUse === "allowed_by_declared_license"
      && /^(?:[a-f0-9]{40}|[a-z0-9]{31})$/.test(sha1 || "") && candidate.sha1 === sha1
      && /^https:\/\/commons\.wikimedia\.org\//i.test(candidate.sourceUrl)
      && /^https?:\/\/creativecommons\.org\//i.test(candidate.licenseUrl)
      && candidate.license && attribution?.trim() && permissionRef?.trim()
      && personalityRights === "confirmed"
      && Array.isArray(approvedUses) && approvedUses.includes("commercial_web")
      && visualReview === "passed" && !Object.hasOwn(manifest, id);
    if (!eligible) throw new Error("Invalid, incomplete or duplicate portrait approval: " + id);
    const { left, top, width, height } = crop || {};
    if (![left, top, width, height].every(Number.isInteger) || left < 0 || top < 0 || width < 480
      || width * 4 !== height * 3 || left + width > candidate.width || top + height > candidate.height) {
      throw new Error("Invalid reviewed 3:4 portrait crop: " + id);
    }
    const shareLicensed = /^https?:\/\/creativecommons\.org\/(?:licenses\/by\/4\.0|publicdomain\/zero\/1\.0)\/?$/i.test(candidate.licenseUrl);
    manifest[id] = {
      src: "/portraits/" + id + "-480.webp",
      smallSrc: "/portraits/" + id + "-240.webp",
      attribution,
      sourceUrl: candidate.sourceUrl,
      license: candidate.license,
      licenseUrl: candidate.licenseUrl.replace(/^http:/i, "https:"),
      shareSourceUrl: Number.isSafeInteger(candidate.commonsPageId) ? "https://commons.wikimedia.org/?curid=" + candidate.commonsPageId : null,
      shareAllowed: shareLicensed && Number.isSafeInteger(candidate.commonsPageId)
        && [...attribution].length <= 180 && approvedUses.includes("share_card")
    };
  }
  return manifest;
}

export async function readPortraitInputs() {
  const filenames = ["../public/data/celebrities.json", "../data/portrait-audit.json", "../data/portrait-approvals.json"];
  return Promise.all(filenames.map(async (file) => JSON.parse(await readFile(new URL(file, import.meta.url)))));
}

export function preparedFilename({ id, sha1, crop }, width) {
  return [id, sha1, crop.left, crop.top, crop.width, crop.height, width].join("-") + ".webp";
}
