export const ENGINE_VERSION = "starsaju-samju-1.0.0";
export const CALCULATION_RESOLUTION = "양력 생년월일·한국 표준시·삼주·절기 분 단위 근사";

export const STEMS = Object.freeze(["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"]);
export const BRANCHES = Object.freeze(["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"]);
export const ELEMENTS = Object.freeze(["목", "화", "토", "금", "수"]);

const STEM_ELEMENT = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
const BRANCH_ELEMENT = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
const PRODUCES = [1, 2, 3, 4, 0];
const CONTROLS = [2, 3, 4, 0, 1];
const TERM_MINUTES = [0, 21208, 42467, 63836, 85337, 107014, 128867, 150921, 173149, 195551, 218072, 240693, 263343, 285989, 308563, 331033, 353350, 375494, 397447, 419210, 440795, 462224, 483532, 504758];
const TERM_NAMES = ["소한", "대한", "입춘", "우수", "경칩", "춘분", "청명", "곡우", "입하", "소만", "망종", "하지", "소서", "대서", "입추", "처서", "백로", "추분", "한로", "상강", "입동", "소설", "대설", "동지"];
const MONTH_JIE = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
const BASE_TERM_UTC = Date.UTC(1900, 0, 6, 2, 5);
const TROPICAL_YEAR_MS = 31556925974.7;

const SIX_HARMONIES = new Set(["0-1", "2-11", "3-10", "4-9", "5-8", "6-7"]);
const CLASHES = new Set(["0-6", "1-7", "2-8", "3-9", "4-10", "5-11"]);
const HARMS = new Set(["0-7", "1-6", "2-5", "3-4", "8-11", "9-10"]);
const BREAKS = new Set(["0-9", "1-4", "2-11", "3-6", "5-8", "7-10"]);
const THREE_HARMONIES = [new Set([8, 0, 4]), new Set([11, 3, 7]), new Set([2, 6, 10]), new Set([5, 9, 1])];

function pairKey(a, b) {
  return a < b ? a + "-" + b : b + "-" + a;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

export function isValidDateString(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const parts = value.split("-").map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return date.getUTCFullYear() === parts[0] && date.getUTCMonth() === parts[1] - 1 && date.getUTCDate() === parts[2] && parts[0] >= 1901 && parts[0] <= 2100;
}

export function solarTermUtc(year, termIndex) {
  return new Date(BASE_TERM_UTC + TROPICAL_YEAR_MS * (year - 1900) + TERM_MINUTES[termIndex] * 60000);
}

function kstDateKey(date) {
  const shifted = new Date(date.getTime() + 9 * 3600000);
  return shifted.getUTCFullYear() + "-" + pad(shifted.getUTCMonth() + 1) + "-" + pad(shifted.getUTCDate());
}

function localNoonUtc(dateString) {
  return new Date(dateString + "T03:00:00.000Z");
}

function julianDayNumber(year, month, day) {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

function pillar(stem, branch) {
  const normalizedStem = ((stem % 10) + 10) % 10;
  const normalizedBranch = ((branch % 12) + 12) % 12;
  return Object.freeze({
    stem: normalizedStem,
    branch: normalizedBranch,
    text: STEMS[normalizedStem] + BRANCHES[normalizedBranch],
    stemElement: ELEMENTS[STEM_ELEMENT[normalizedStem]],
    branchElement: ELEMENTS[BRANCH_ELEMENT[normalizedBranch]]
  });
}

function monthBoundaryList(year) {
  const rows = [];
  for (let y = year - 1; y <= year + 1; y += 1) {
    for (let monthIndex = 0; monthIndex <= 10; monthIndex += 1) {
      rows.push({ at: solarTermUtc(y, MONTH_JIE[monthIndex]), monthIndex, solarYear: y, term: TERM_NAMES[MONTH_JIE[monthIndex]] });
    }
    rows.push({ at: solarTermUtc(y, 0), monthIndex: 11, solarYear: y - 1, term: TERM_NAMES[0] });
  }
  return rows.sort((a, b) => a.at - b.at);
}

export function calculateSamju(dateString) {
  if (!isValidDateString(dateString)) throw new RangeError("유효한 양력 생년월일이 아닙니다.");
  const parts = dateString.split("-").map(Number);
  const [year, month, day] = parts;
  const noon = localNoonUtc(dateString);
  const lichun = solarTermUtc(year, 2);
  const solarYear = noon >= lichun ? year : year - 1;
  const yearCycle = ((solarYear - 4) % 60 + 60) % 60;
  const yearPillar = pillar(yearCycle % 10, yearCycle % 12);
  const boundaries = monthBoundaryList(year);
  let active = boundaries[0];
  for (const boundary of boundaries) {
    if (boundary.at <= noon) active = boundary;
    else break;
  }
  const activeYearStem = ((active.solarYear - 4) % 10 + 10) % 10;
  const firstMonthStem = ((activeYearStem % 5) * 2 + 2) % 10;
  const monthPillar = pillar(firstMonthStem + active.monthIndex, 2 + active.monthIndex);
  const jdn = julianDayNumber(year, month, day);
  const dayCycle = ((jdn + 49) % 60 + 60) % 60;
  const dayPillar = pillar(dayCycle % 10, dayCycle % 12);
  const sameDayBoundaries = boundaries.filter((row) => kstDateKey(row.at) === dateString);
  const boundaryUncertain = sameDayBoundaries.length > 0;
  return Object.freeze({
    date: dateString,
    year: yearPillar,
    month: monthPillar,
    day: dayPillar,
    boundaryUncertain,
    boundaryTerms: sameDayBoundaries.map((row) => row.term),
    engineVersion: ENGINE_VERSION,
    resolution: CALCULATION_RESOLUTION
  });
}

export function samjuFromTexts(yearText, monthText, dayText) {
  function parse(text) {
    const stem = STEMS.indexOf(text && text[0]);
    const branch = BRANCHES.indexOf(text && text[1]);
    if (stem < 0 || branch < 0) throw new RangeError("삼주 데이터가 올바르지 않습니다.");
    return pillar(stem, branch);
  }
  return { year: parse(yearText), month: parse(monthText), day: parse(dayText) };
}

function allElements(samju) {
  const counts = [0, 0, 0, 0, 0];
  for (const key of ["year", "month", "day"]) {
    counts[STEM_ELEMENT[samju[key].stem]] += 1;
    counts[BRANCH_ELEMENT[samju[key].branch]] += 1;
  }
  return counts;
}

function elementFit(a, b) {
  const ea = STEM_ELEMENT[a.day.stem];
  const eb = STEM_ELEMENT[b.day.stem];
  if (PRODUCES[ea] === eb || PRODUCES[eb] === ea) return 1;
  if (ea === eb) return 0.75;
  if (CONTROLS[ea] === eb || CONTROLS[eb] === ea) return 0.48;
  return 0.62;
}

function branchRelation(a, b) {
  const key = pairKey(a, b);
  if (SIX_HARMONIES.has(key)) return { value: 1, label: "육합" };
  if (THREE_HARMONIES.some((group) => group.has(a) && group.has(b))) return { value: 0.9, label: "삼합 흐름" };
  if (CLASHES.has(key)) return { value: 0.25, label: "충" };
  if (HARMS.has(key)) return { value: 0.4, label: "해" };
  if (BREAKS.has(key)) return { value: 0.5, label: "파" };
  if (a === b) return { value: 0.72, label: "같은 지지" };
  return { value: 0.64, label: "중립" };
}

function complementScore(a, b) {
  const ac = allElements(a);
  const bc = allElements(b);
  let support = 0;
  for (let i = 0; i < 5; i += 1) {
    const needA = Math.max(0, 1 - ac[i] / 2);
    const needB = Math.max(0, 1 - bc[i] / 2);
    support += needA * Math.min(1, bc[i] / 2) + needB * Math.min(1, ac[i] / 2);
  }
  return Math.min(1, 0.45 + support / 5);
}

export function scoreCompatibility(userSamju, celebritySamju) {
  const element = elementFit(userSamju, celebritySamju);
  const dayBranch = branchRelation(userSamju.day.branch, celebritySamju.day.branch);
  const monthBranch = branchRelation(userSamju.month.branch, celebritySamju.month.branch);
  const yearBranch = branchRelation(userSamju.year.branch, celebritySamju.year.branch);
  const dayStemParity = userSamju.day.stem % 2 !== celebritySamju.day.stem % 2 ? 1 : 0.72;
  const complement = complementScore(userSamju, celebritySamju);
  const raw = element * 28 + dayBranch.value * 27 + monthBranch.value * 13 + yearBranch.value * 7 + dayStemParity * 10 + complement * 15;
  const score = Math.max(42, Math.min(98, Math.round((45 + raw * 0.52) * 10) / 10));
  const reasons = [];
  if (dayBranch.value >= 0.9) reasons.push("일지의 " + dayBranch.label + "이 관계의 자연스러운 호흡을 돕습니다.");
  else if (dayBranch.value <= 0.4) reasons.push("일지에 " + dayBranch.label + "이 있어 속도와 표현 방식을 맞추는 노력이 필요합니다.");
  else reasons.push("일지 관계가 한쪽으로 치우치지 않아 대화로 균형을 만들기 좋습니다.");
  if (element >= 0.9) reasons.push("두 일간의 오행이 상생하여 서로의 강점을 살리는 흐름입니다.");
  else if (complement >= 0.7) reasons.push("삼주의 오행 분포가 서로 부족한 기운을 보완합니다.");
  else reasons.push("비슷한 기운이 강해 공감은 빠르지만 역할 분담이 중요합니다.");
  reasons.push("월지 " + monthBranch.label + "·연지 " + yearBranch.label + "을 함께 반영한 복합 점수입니다.");
  return Object.freeze({
    score,
    reasons,
    evidence: {
      dayStemElement: ELEMENTS[STEM_ELEMENT[userSamju.day.stem]] + "↔" + ELEMENTS[STEM_ELEMENT[celebritySamju.day.stem]],
      dayBranch: dayBranch.label,
      monthBranch: monthBranch.label,
      yearBranch: yearBranch.label,
      elementComplement: Math.round(complement * 100)
    },
    engineVersion: ENGINE_VERSION
  });
}

export function rankCelebrities(userSamju, celebrities, targetGender) {
  return celebrities
    .filter((person) => targetGender === "all" || person.gender === targetGender)
    .map((person) => {
      const samju = samjuFromTexts(person.year_pillar, person.month_pillar, person.day_pillar);
      return { ...person, compatibility: scoreCompatibility(userSamju, samju) };
    })
    .sort((a, b) => b.compatibility.score - a.compatibility.score || a.name.localeCompare(b.name, "ko"));
}
