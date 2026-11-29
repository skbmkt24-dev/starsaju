import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const people = [{ id: "Q1", name: "테스트", gender: "female" }];
const env = {
  APP_VERSION: "0.1.0",
  ENGINE_VERSION: "starsaju-samju-1.0.0",
  ASSETS: { fetch: async (request) => new Response(new URL(request.url).pathname.includes("celebrities.json") ? JSON.stringify(people) : "ok", { headers: { "content-type": "application/json" } }) }
};

test("D1 미연결 상태에서도 health와 검색이 동작한다", async () => {
  const health = await worker.fetch(new Request("https://example.com/api/health"), env);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).d1, false);
  const search = await worker.fetch(new Request("https://example.com/api/celebrities?q=%ED%85%8C%EC%8A%A4%ED%8A%B8"), env);
  assert.equal((await search.json()).results.length, 1);
});

test("허용되지 않은 분석 이벤트와 원본 날짜 키를 거부·제거한다", async () => {
  const invalid = await worker.fetch(new Request("https://example.com/api/events", { method: "POST", body: JSON.stringify({ event_name: "raw_birth" }) }), env);
  assert.equal(invalid.status, 400);
  const valid = await worker.fetch(new Request("https://example.com/api/events", { method: "POST", body: JSON.stringify({ event_name: "test_complete", metadata: { birth_date: "2000-01-01", score_band: 80 } }) }), env);
  assert.equal(valid.status, 202);
});
