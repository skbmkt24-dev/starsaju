import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { calculateSamju } from "../public/js/saju-core.js";

const path = resolve(import.meta.dirname, "../public/data/celebrities.json");
const people = JSON.parse(await readFile(path, "utf8"));
const ids = new Set();
const identity = new Set();
const counts = { male: 0, female: 0, official_profile: 0, wikidata_wikipedia: 0, boundary_uncertain: 0 };
const errors = [];
for (const person of people) {
  if (!/^Q\d+$/.test(person.id)) errors.push(person.id + ": invalid Wikidata id");
  if (ids.has(person.id)) errors.push(person.id + ": duplicate id");
  ids.add(person.id);
  const identityKey = person.name + "|" + person.birth_date;
  if (identity.has(identityKey)) errors.push(identityKey + ": duplicate identity");
  identity.add(identityKey);
  if (!Object.hasOwn(counts, person.gender)) errors.push(person.id + ": invalid gender");
  else counts[person.gender] += 1;
  if (!person.name || !person.birth_date || !person.occupation || !person.wikidata_url || !person.source_url) errors.push(person.id + ": missing field");
  if (!/^https:\/\//.test(person.source_url)) errors.push(person.id + ": invalid source url");
  if (Object.hasOwn(counts, person.verification_status)) counts[person.verification_status] += 1;
  const samju = calculateSamju(person.birth_date);
  if (samju.year.text !== person.year_pillar || samju.month.text !== person.month_pillar || samju.day.text !== person.day_pillar) errors.push(person.id + ": stale pillars");
  if (Boolean(person.boundary_uncertain) !== samju.boundaryUncertain) errors.push(person.id + ": stale boundary flag");
  if (person.boundary_uncertain) counts.boundary_uncertain += 1;
}
if (errors.length) throw new Error(errors.slice(0, 30).join("\n"));
if (!people.length) throw new Error("연예인 데이터가 비어 있습니다.");
console.log(JSON.stringify({ total: people.length, ...counts }, null, 2));
