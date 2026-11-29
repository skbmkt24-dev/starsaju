import test from "node:test";
import assert from "node:assert/strict";
import { readPortraitInputs, selectPortraits } from "../scripts/portrait-manifest.mjs";

const people = [{ id: "Q1" }];
const file = "File:Fixture.webp";
const candidate = {
  status: "available", copyrightCommercialUse: "allowed_by_declared_license",
  sha1: "0000000000000000000000000000000000000000", width: 900, height: 1200, commonsPageId: 10,
  sourceUrl: "https://commons.wikimedia.org/wiki/File:Fixture.webp",
  license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"
};
const audit = { people: [{ id: "Q1", files: [file] }], files: { [file]: candidate } };
const approval = {
  id: "Q1", file, sha1: candidate.sha1, personalityRights: "confirmed",
  permissionRef: "Synthetic test record", attribution: "Test author", approvedUses: ["commercial_web", "share_card"],
  crop: { left: 0, top: 0, width: 600, height: 800 }, visualReview: "passed"
};

test("a Commons license alone cannot publish a portrait", () => {
  assert.deepEqual(selectPortraits(people, audit, []), {});
  assert.throws(() => selectPortraits(people, audit, [{ ...approval, personalityRights: "permission_not_verified" }]));
  assert.throws(() => selectPortraits(people, audit, [{ ...approval, permissionRef: "" }]));
  assert.throws(() => selectPortraits(people, audit, [{ ...approval, sha1: "changed" }]));
});

test("approved web portraits still require a reviewed crop and separate share permission", () => {
  assert.throws(() => selectPortraits(people, audit, [{ ...approval, visualReview: "pending" }]));
  assert.throws(() => selectPortraits(people, audit, [{ ...approval, crop: { ...approval.crop, top: 500 } }]));
  const webOnly = selectPortraits(people, audit, [{ ...approval, approvedUses: ["commercial_web"] }]);
  assert.equal(webOnly.Q1.shareAllowed, false);
  const allowShare = selectPortraits(people, audit, [approval]);
  assert.equal(allowShare.Q1.shareAllowed, true);
  assert.equal(allowShare.Q1.src, "/portraits/Q1-480.webp");
  const shareAlike = { ...candidate, license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" };
  assert.equal(selectPortraits(people, { ...audit, files: { [file]: shareAlike } }, [approval]).Q1.shareAllowed, false);
});

test("the stored audit covers the existing celebrity dataset and references known files", async () => {
  const [people, audit, approvals] = await readPortraitInputs();
  assert.equal(people.length, 1000);
  assert.equal(audit.people.length, people.length);
  for (const entry of audit.people) {
    for (const title of entry.files) assert.ok(Object.hasOwn(audit.files, title));
  }
  assert.doesNotThrow(() => selectPortraits(people, audit, approvals));
});
