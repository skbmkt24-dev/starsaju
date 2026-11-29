import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { calculateSamju } from "../public/js/saju-core.js";

const ENDPOINT = "https://query.wikidata.org/sparql";
const TARGET_PER_GENDER = Number(process.env.STARSAJU_TARGET_PER_GENDER || 500);
const occupations = [
  ["Q33999", "배우"], ["Q177220", "가수"], ["Q947873", "방송인"],
  ["Q245068", "코미디언"], ["Q4610556", "모델"], ["Q639669", "음악가"], ["Q5716684", "무용가"]
];
const genders = [["Q6581097", "male"], ["Q6581072", "female"]];

function sparql(target, gender) {
  return [
    "SELECT DISTINCT ?person ?personLabel ?birth ?occupationLabel ?article ?official WHERE {",
    "  ?person wdt:P31 wd:Q5; wdt:P27 wd:Q884; wdt:P21 wd:" + gender + "; wdt:P569 ?birth; wdt:P106 ?occupation.",
    "  ?occupation wdt:P279* wd:" + target + ".",
    "  ?article schema:about ?person; schema:isPartOf <https://ko.wikipedia.org/>.",
    "  OPTIONAL { ?person wdt:P856 ?official. }",
    "  FILTER(?birth >= \"1940-01-01T00:00:00Z\"^^xsd:dateTime)",
    "  FILTER(?birth <= \"2008-11-29T00:00:00Z\"^^xsd:dateTime)",
    "  FILTER NOT EXISTS { ?person wdt:P570 ?death. }",
    "  SERVICE wikibase:label { bd:serviceParam wikibase:language \"ko,en\". }",
    "}",
    "ORDER BY DESC(?birth)",
    "LIMIT 1200"
  ].join("\n");
}

async function query(target, gender) {
  const body = new URLSearchParams({ query: sparql(target, gender), format: "json" });
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8", "accept": "application/sparql-results+json", "user-agent": "StarSaju/0.1.0 (https://github.com/skbmkt24-dev/starsaju)" },
    body,
    signal: AbortSignal.timeout(90000)
  });
  if (!response.ok) throw new Error("Wikidata query failed: " + response.status + " " + await response.text());
  return (await response.json()).results.bindings;
}

const records = new Map();
const identities = new Set();
for (const [genderQid, gender] of genders) {
  for (const [occupationQid, fallbackOccupation] of occupations) {
    if ([...records.values()].filter((row) => row.gender === gender).length >= TARGET_PER_GENDER) break;
    let rows;
    try {
      rows = await query(occupationQid, genderQid);
    } catch (error) {
      console.warn(gender + " " + occupationQid + " failed: " + error.message);
      continue;
    }
    for (const row of rows) {
      const id = row.person.value.split("/").pop();
      if (records.has(id)) continue;
      const birthDate = row.birth.value.slice(0, 10);
      const identityKey = row.personLabel.value.trim() + "|" + birthDate;
      if (identities.has(identityKey)) continue;
      const samju = calculateSamju(birthDate);
      const official = row.official && row.official.value.startsWith("https://") ? row.official.value : "";
      records.set(id, {
        id,
        name: row.personLabel.value,
        gender,
        birth_date: birthDate,
        occupation: row.occupationLabel ? row.occupationLabel.value : fallbackOccupation,
        wikidata_url: row.person.value,
        source_url: official || row.article.value,
        verification_status: official ? "official_profile" : "wikidata_wikipedia",
        year_pillar: samju.year.text,
        month_pillar: samju.month.text,
        day_pillar: samju.day.text,
        boundary_uncertain: samju.boundaryUncertain,
        updated_at: new Date().toISOString()
      });
      identities.add(identityKey);
      if ([...records.values()].filter((item) => item.gender === gender).length >= TARGET_PER_GENDER) break;
    }
    console.log(gender + " collected: " + [...records.values()].filter((row) => row.gender === gender).length);
  }
}

const people = [...records.values()]
  .filter((person) => genders.some(([, gender]) => gender === person.gender))
  .sort((a, b) => a.gender.localeCompare(b.gender) || a.name.localeCompare(b.name, "ko"));
const output = resolve(import.meta.dirname, "../public/data/celebrities.json");
await writeFile(output, JSON.stringify(people, null, 2) + "\n", "utf8");
console.log("Wrote " + people.length + " verified records to " + output);
