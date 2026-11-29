import { calculateSamju, isValidDateString, rankCelebrities, samjuFromTexts, scoreCompatibility, ENGINE_VERSION } from "./saju-core.js";
import { track } from "./analytics.js";
import { mountGeneralAd, requestRewardedAd } from "./ads.js";

const config = window.STARSAJU_CONFIG || {};
const state = { people: [], samju: null, ranking: [], targetGender: "male" };
const $ = (selector) => document.querySelector(selector);
const intro = $("#intro");
const loading = $("#loading");
const results = $("#results");
const form = $("#destiny-form");
const error = $("#form-error");
let portraits = {};
const portraitManifest = fetch("/data/portraits.json", { signal: AbortSignal.timeout(1500) })
  .then((response) => response.ok ? response.json() : {})
  .then((manifest) => { portraits = manifest; })
  .catch(() => {});

async function loadPeople() {
  const response = await fetch("/data/celebrities.json");
  if (!response.ok) throw new Error("연예인 데이터를 불러오지 못했습니다.");
  state.people = await response.json();
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { toast.hidden = true; }, 2600);
}

function cardHtml(person, index, compact) {
  const c = person.compatibility;
  const featured = index === 0 && !compact;
  const uncertain = person.boundary_uncertain ? '<p class="uncertain">이 인물은 절기 경계일 출생으로 월주에 불확실성이 있습니다.</p>' : "";
  const reasons = c.reasons.slice(0, compact ? 2 : 3).map((reason) => "<li>" + escapeHtml(reason) + "</li>").join("");
  return '<article class="match-card ' + (featured ? "first" : "") + '">' +
    '<div class="match-profile">' + portraitHtml(person, featured) +
    '<div class="match-head"><div><span class="rank">' + (compact ? "최애" : index + 1 + "위") + '</span><h3 class="match-name">' + escapeHtml(person.name) + '</h3><p class="match-meta">' + escapeHtml(person.occupation) + " · " + person.birth_date.slice(0, 4) + "년생</p></div>" +
    '<div class="score"><strong>' + c.score + '</strong><small>점</small></div></div></div>' +
    '<ul class="reason-list">' + reasons + '</ul>' +
    '<div class="evidence"><span>일간 ' + escapeHtml(c.evidence.dayStemElement) + '</span><span>일지 ' + escapeHtml(c.evidence.dayBranch) + '</span><span>오행 보완 ' + c.evidence.elementComplement + '%</span></div>' + uncertain + '</article>';
}

function portraitHtml(person, featured, thumbnail = false) {
  const photo = portraits[person.id];
  const fallback = '<span class="portrait-placeholder" aria-hidden="true"><b>✦</b></span>';
  const image = photo ? '<img src="' + escapeHtml(featured ? photo.src : photo.smallSrc) +
    '" alt="" width="240" height="320" loading="lazy" decoding="async">' : "";
  const frame = '<span class="portrait-frame">' + fallback + image + '</span>';
  if (thumbnail) return '<span class="portrait portrait-thumbnail">' + frame + '</span>';
  const credit = photo ? '<figcaption class="portrait-credit">' + portraitCredit(photo) + '</figcaption>' : "";
  return '<figure class="portrait">' + frame + credit + '</figure>';
}

function portraitCredit(photo) {
  return '<a href="' + escapeHtml(photo.sourceUrl) +
    '" target="_blank" rel="noopener noreferrer">' + escapeHtml(photo.attribution) +
    '</a> · <a href="' + escapeHtml(photo.licenseUrl) + '" target="_blank" rel="noopener noreferrer">' +
    escapeHtml(photo.license) + '</a> · 자르기';
}

document.addEventListener("error", (event) => {
  if (event.target.matches?.(".portrait-frame img")) {
    event.target.closest(".portrait").classList.add("portrait-unavailable");
    event.target.remove();
  }
}, true);

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char]);
}

function renderResults() {
  $("#top-results").innerHTML = state.ranking.slice(0, 3).map((person, index) => cardHtml(person, index, false)).join("");
  const boundary = state.samju.boundaryUncertain ? " 입력일이 " + state.samju.boundaryTerms.join("·") + " 경계일이라 연·월주가 출생시각에 따라 달라질 수 있습니다." : "";
  $("#calculation-note").textContent = "삼주 " + state.samju.year.text + "·" + state.samju.month.text + "·" + state.samju.day.text + " · 엔진 " + ENGINE_VERSION + "." + boundary;
  results.hidden = false;
  results.scrollIntoView({ behavior: "smooth", block: "start" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  error.hidden = true;
  const data = new FormData(form);
  const birthDate = data.get("birthDate");
  const today = new Date().toISOString().slice(0, 10);
  if (!isValidDateString(birthDate) || birthDate > today) {
    error.textContent = "실제 양력 생년월일을 정확히 입력해 주세요.";
    error.hidden = false;
    return;
  }
  state.targetGender = data.get("targetGender");
  track("test_start", { target_gender: state.targetGender, user_gender: data.get("userGender") });
  intro.hidden = true;
  loading.hidden = false;
  try {
    if (!state.people.length) await loadPeople();
    state.samju = calculateSamju(birthDate);
    state.ranking = rankCelebrities(state.samju, state.people, state.targetGender);
    if (state.ranking.length < 3) throw new Error("조건에 맞는 데이터가 부족합니다.");
    await Promise.all([portraitManifest, new Promise((resolve) => setTimeout(resolve, 850))]);
    loading.hidden = true;
    renderResults();
    track("test_complete", { target_gender: state.targetGender, top_score_band: Math.floor(state.ranking[0].compatibility.score / 10) * 10, boundary_uncertain: state.samju.boundaryUncertain });
    mountGeneralAd($("#general-ad"));
  } catch (cause) {
    loading.hidden = true;
    intro.hidden = false;
    error.textContent = cause.message || "분석을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.";
    error.hidden = false;
  }
});

$("#search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const query = $("#celebrity-query").value.trim().toLocaleLowerCase("ko");
  const container = $("#search-results");
  $("#favorite-result").innerHTML = "";
  if (!query) { container.innerHTML = '<p class="match-meta">이름을 입력해 주세요.</p>'; return; }
  track("celebrity_search", { result_scope: "local_dataset" });
  const matches = state.people.filter((person) => person.name.toLocaleLowerCase("ko").includes(query)).slice(0, 8);
  if (!matches.length) { container.innerHTML = '<p class="match-meta">확보된 검증 데이터에서 찾지 못했습니다.</p>'; return; }
  container.innerHTML = matches.map((person) => '<div class="search-profile"><button class="search-person" type="button" data-id="' + person.id + '">' +
    portraitHtml(person, false, true) + '<span class="search-person-info"><b>' + escapeHtml(person.name) +
    '</b><small>' + escapeHtml(person.occupation) + " · " + person.birth_date.slice(0, 4) +
    '년생</small></span><b>결과 열기</b></button>' +
    (portraits[person.id] ? '<small class="portrait-credit">' + portraitCredit(portraits[person.id]) + '</small>' : "") +
    '</div>').join("");
});

$("#search-results").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-id]");
  if (!button) return;
  button.disabled = true;
  button.querySelector(":scope > b").textContent = "광고 확인 중";
  track("rewarded_ad_request", { ad_mode: config.adMode || "unconfigured" });
  const outcome = await requestRewardedAd();
  if (outcome.status === "unavailable") {
    track("rewarded_ad_unavailable", { fallback_granted: true });
    showToast("현재 송출 가능한 광고가 없어 무료로 열었어요.");
  } else if (outcome.granted) {
    track("rewarded_ad_complete", { ad_mode: config.adMode || "unconfigured" });
  }
  if (!outcome.granted) {
    button.disabled = false;
    button.querySelector(":scope > b").textContent = "다시 열기";
    return;
  }
  const person = state.people.find((item) => item.id === button.dataset.id);
  const samju = samjuFromTexts(person.year_pillar, person.month_pillar, person.day_pillar);
  const enriched = { ...person, compatibility: scoreCompatibility(state.samju, samju) };
  $("#favorite-result").innerHTML = '<div class="favorite-card">' + cardHtml(enriched, 0, true) + "</div>";
  $("#search-results").innerHTML = "";
});

function createShareCanvas() {
  const first = state.ranking[0];
  const canvas = document.createElement("canvas");
  canvas.width = 1080; canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 1080, 1350);
  gradient.addColorStop(0, "#f7f1e5"); gradient.addColorStop(1, "#dfd0ad");
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1080, 1350);
  ctx.strokeStyle = "#a98643"; ctx.lineWidth = 2; ctx.strokeRect(55, 55, 970, 1240);
  ctx.fillStyle = "#a98643"; ctx.font = "28px Georgia"; ctx.textAlign = "center"; ctx.fillText("✦  STARSAJU  ✦", 540, 150);
  ctx.fillStyle = "#191813"; ctx.font = "58px serif"; ctx.fillText("나의 운명의 이상형", 540, 275);
  const photo = portraits[first.id];
  const image = $("#top-results .first .portrait-frame img");
  const includePhoto = Boolean(photo?.shareAllowed && image?.complete && image.naturalWidth);
  if (includePhoto) ctx.drawImage(image, 366, 312, 348, 464);
  ctx.font = includePhoto ? "bold 72px sans-serif" : "bold 112px sans-serif";
  ctx.fillText(first.name, 540, includePhoto ? 875 : 500, 850);
  ctx.fillStyle = "#a98643";
  ctx.font = includePhoto ? "114px Georgia" : "180px Georgia";
  ctx.fillText(String(first.compatibility.score), 520, includePhoto ? 997 : 750);
  ctx.font = "42px sans-serif"; ctx.fillText("점", 708, includePhoto ? 992 : 740);
  ctx.fillStyle = "#191813"; ctx.font = "34px sans-serif";
  ctx.fillText(first.compatibility.reasons[0], 540, includePhoto ? 1058 : 890, 850);
  ctx.fillStyle = "#716d62"; ctx.font = "27px sans-serif"; ctx.fillText("삼주 기반 오락용 궁합 지표 · " + ENGINE_VERSION, 540, 1180);
  if (includePhoto) {
    ctx.font = "20px sans-serif";
    const credit = [...photo.attribution];
    for (let i = 0; i < credit.length; i += 40) {
      ctx.fillText(credit.slice(i, i + 40).join(""), 540, 1093 + (i / 40) * 16, 900);
    }
    ctx.fillText(photo.sourceUrl.length < 75 ? photo.sourceUrl : photo.shareSourceUrl, 540, 1218, 900);
    ctx.fillText(photo.licenseUrl + " · 자르기 및 크기 조정", 540, 1248, 900);
  }
  return canvas;
}

function canvasBlob(canvas) { return new Promise((resolve) => canvas.toBlob(resolve, "image/png")); }

$("#save-card").addEventListener("click", async () => {
  const blob = await canvasBlob(createShareCanvas());
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob); link.download = "starsaju-result.png"; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  track("result_share", { method: "download" });
});

$("#share-result").addEventListener("click", async () => {
  const blob = await canvasBlob(createShareCanvas());
  const file = new File([blob], "starsaju-result.png", { type: "image/png" });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ title: "운명의 이상형 — StarSaju", text: "나의 사주 궁합 TOP 1은 " + state.ranking[0].name + "!", files: [file] });
    else throw new Error("share unavailable");
    track("result_share", { method: "native" });
  } catch { showToast("공유를 취소했거나 이 브라우저에서 지원하지 않아요."); }
});

$("#restart").addEventListener("click", () => {
  results.hidden = true; intro.hidden = false; $("#favorite-result").innerHTML = ""; $("#search-results").innerHTML = ""; window.scrollTo({ top: 0, behavior: "smooth" });
});

const cta = $("#main-cta");
if (config.mainCtaUrl) {
  cta.href = config.mainCtaUrl; cta.removeAttribute("aria-disabled"); cta.addEventListener("click", () => track("main_cta_click", { destination_configured: true }));
} else {
  cta.querySelector("span").textContent = "운명의 교집합 준비 중";
}
track("page_view", { app_version: config.appVersion || "0.1.1" });
