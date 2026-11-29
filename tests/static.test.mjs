import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("필수 분석 이벤트와 법적 문서가 포함된다", async () => {
  const analytics = await readFile(new URL("../public/js/analytics.js", import.meta.url), "utf8");
  for (const eventName of ["page_view", "test_start", "test_complete", "result_share", "celebrity_search", "rewarded_ad_request", "rewarded_ad_complete", "rewarded_ad_unavailable", "main_cta_click"]) assert.ok(analytics.includes(eventName));
  const privacy = await readFile(new URL("../public/privacy.html", import.meta.url), "utf8");
  const terms = await readFile(new URL("../public/terms.html", import.meta.url), "utf8");
  assert.ok(privacy.includes("생년월일"));
  assert.ok(terms.includes("과학적 확률"));
});
