import { readFile, writeFile } from "node:fs/promises";

const people = JSON.parse(await readFile(new URL("../public/data/celebrities.json", import.meta.url)));
const wikidata = "https://www.wikidata.org/w/api.php";
const commons = "https://commons.wikimedia.org/w/api.php";
const output = new URL("../data/portrait-audit.json", import.meta.url);
const userAgent = "StarSajuPortraitAudit/0.1.1 (https://github.com/skbmkt24-dev/starsaju)";

async function query(endpoint, parameters) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...parameters });
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": userAgent },
        signal: AbortSignal.timeout(25000)
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      if (data.error) throw new Error(data.error.code + ": " + data.error.info);
      return data;
    } catch (error) {
      if (attempt === 3) throw new Error(url.hostname + ": " + error.message, { cause: error });
      await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
    }
  }
}

async function batches(items, size, callback) {
  for (let start = 0; start < items.length; start += size) {
    await callback(items.slice(start, start + size));
    if (start % (size * 10) === 0) console.log(start + size, "/", items.length);
  }
}

function licenseAssessment(url) {
  if (/^https?:\/\/creativecommons\.org\/(?:licenses\/(?:by|by-sa)\/\d\.\d(?:\/[a-z-]+)?|publicdomain\/zero\/1\.0)\/?$/i.test(url || "")) return "allowed_by_declared_license";
  if (/\/licenses\/[^/]*(?:nc|nd)(?:-|\/)/i.test(url || "")) return "restricted";
  return "unconfirmed";
}

const wikidataPeople = [];
await batches(people, 40, async (group) => {
  const data = await query(wikidata, { action: "wbgetentities", ids: group.map((p) => p.id).join("|"), props: "claims", redirects: "yes" });
  const redirects = new Map((data.redirects || []).map(({ from, to }) => [from, to]));
  for (const { id } of group) {
    const resolvedId = redirects.get(id) || id;
    const entity = data.entities?.[resolvedId];
    const statements = (entity?.claims?.P18 || []).filter((row) => row.rank !== "deprecated" && row.mainsnak.datavalue?.type === "string");
    const files = [...new Set(statements.sort((a, b) => Number(b.rank === "preferred") - Number(a.rank === "preferred"))
      .map((row) => "File:" + row.mainsnak.datavalue.value.replaceAll("_", " ").normalize("NFC")))];
    wikidataPeople.push({ id, wikidataStatus: files.length ? "found" : entity && !Object.hasOwn(entity, "missing") ? "no_p18" : "entity_unavailable", files });
  }
});

const titles = [...new Set(wikidataPeople.flatMap((person) => person.files))].sort();
const files = {};
await batches(titles, 8, async (group) => {
  const { query: result } = await query(commons, {
    action: "query", prop: "imageinfo", titles: group.join("|"), redirects: "1",
    iiprop: "url|extmetadata|size|mime|sha1", iiextmetadatalanguage: "en",
    iiextmetadatafilter: "Artist|Credit|LicenseShortName|LicenseUrl|UsageTerms|Restrictions|AttributionRequired"
  });
  const aliases = new Map([...(result?.normalized || []), ...(result?.redirects || [])].map(({ from, to }) => [from, to]));
  const pages = new Map((result?.pages || []).map((page) => [page.title, page]));
  for (const title of group) {
    let canonical = title;
    for (let i = 0; i < 5 && aliases.has(canonical); i += 1) canonical = aliases.get(canonical);
    const page = pages.get(canonical);
    const info = page?.imageinfo?.[0];
    const meta = (key) => info?.extmetadata?.[key]?.value || null;
    const declaredLicenseUrl = meta("LicenseUrl");
    const licenseUrl = declaredLicenseUrl?.replace(/\/(?:deed|legalcode)(?:\.[\w-]+)?\/?$/, "") || null;
    files[title] = {
      status: info ? "available" : "commons_unavailable",
      fileTitle: page?.title || canonical,
      commonsPageId: page?.pageid || null,
      sourceUrl: info?.descriptionurl || "https://commons.wikimedia.org/wiki/" + encodeURIComponent(canonical.replaceAll(" ", "_")),
      originalUrl: info?.url || null,
      sha1: info?.sha1 || null,
      width: info?.width || null,
      height: info?.height || null,
      mime: info?.mime || null,
      artistHtml: meta("Artist"),
      creditHtml: meta("Credit"),
      license: meta("LicenseShortName"),
      licenseUrl,
      declaredLicenseUrl,
      usageTerms: meta("UsageTerms"),
      commonsRestrictions: meta("Restrictions"),
      attributionRequired: meta("AttributionRequired"),
      copyrightCommercialUse: licenseAssessment(licenseUrl),
      personalityRights: info ? "permission_not_verified" : "source_unavailable",
      visualReview: "pending"
    };
  }
});

await writeFile(output, JSON.stringify({ collectedAt: new Date().toISOString(), people: wikidataPeople, files }, null, 2) + "\n");
console.log(JSON.stringify({
  checked: wikidataPeople.length,
  p18: wikidataPeople.filter((p) => p.files.length).length,
  commons: wikidataPeople.filter((p) => p.files.some((file) => files[file].status === "available")).length,
  totalFiles: titles.length
}));
