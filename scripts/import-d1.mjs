import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const people = JSON.parse(await readFile(resolve(root, "public/data/celebrities.json"), "utf8"));
const quote = (value) => "'" + String(value ?? "").replaceAll("'", "''") + "'";
const rows = people.map((p) => "(" + [p.id, p.name, p.gender, p.birth_date, p.occupation, p.wikidata_url, p.source_url, p.verification_status, p.year_pillar, p.month_pillar, p.day_pillar, p.boundary_uncertain ? 1 : 0, p.updated_at].map(quote).join(",") + ")");
const sql = "DELETE FROM celebrities;\nINSERT INTO celebrities(id,name,gender,birth_date,occupation,wikidata_url,source_url,verification_status,year_pillar,month_pillar,day_pillar,boundary_uncertain,updated_at) VALUES\n" + rows.join(",\n") + ";\n";
const temp = resolve(root, ".wrangler/tmp");
await mkdir(temp, { recursive: true });
const output = resolve(temp, "celebrities.sql");
await writeFile(output, sql, "utf8");
console.log(output);
