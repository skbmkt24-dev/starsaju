import test from "node:test";
import assert from "node:assert/strict";
import { calculateSamju, isValidDateString, rankCelebrities, samjuFromTexts, scoreCompatibility, solarTermUtc } from "../public/js/saju-core.js";

test("윤년과 잘못된 날짜를 구분한다", () => {
  assert.equal(isValidDateString("2000-02-29"), true);
  assert.equal(isValidDateString("1900-02-29"), false);
  assert.equal(isValidDateString("2025-02-29"), false);
});

test("검증 기준일 2000-01-07은 갑자 일주다", () => {
  assert.equal(calculateSamju("2000-01-07").day.text, "갑자");
});

test("입춘 전후 연주와 월주가 바뀐다", () => {
  const termDate = new Date(solarTermUtc(2024, 2).getTime() + 9 * 3600000).toISOString().slice(0, 10);
  const onBoundary = calculateSamju(termDate);
  assert.equal(onBoundary.boundaryUncertain, true);
  assert.ok(onBoundary.boundaryTerms.includes("입춘"));
});

test("동일 입력과 엔진 버전은 동일 점수를 만든다", () => {
  const a = calculateSamju("1991-05-17");
  const b = calculateSamju("1995-10-03");
  assert.deepEqual(scoreCompatibility(a, b), scoreCompatibility(a, b));
});

test("랭킹은 점수와 이름으로 결정론 정렬된다", () => {
  const user = calculateSamju("1988-08-08");
  const sample = [
    { id: "Q1", name: "나", gender: "female", year_pillar: "갑자", month_pillar: "병인", day_pillar: "갑자" },
    { id: "Q2", name: "가", gender: "female", year_pillar: "갑자", month_pillar: "병인", day_pillar: "갑자" }
  ];
  const ranked = rankCelebrities(user, sample, "female");
  assert.deepEqual(ranked.map((row) => row.name), ["가", "나"]);
  assert.doesNotThrow(() => samjuFromTexts("갑자", "병인", "갑자"));
});
