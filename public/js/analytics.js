const config = window.STARSAJU_CONFIG || {};
const allowed = new Set(["page_view", "test_start", "test_complete", "result_share", "celebrity_search", "rewarded_ad_request", "rewarded_ad_complete", "rewarded_ad_unavailable", "main_cta_click"]);
let sessionId = sessionStorage.getItem("starsaju_session");
if (!sessionId) {
  sessionId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
  sessionStorage.setItem("starsaju_session", sessionId);
}

if (config.ga4MeasurementId) {
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(config.ga4MeasurementId);
  document.head.append(script);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag("js", new Date());
  window.gtag("config", config.ga4MeasurementId, { send_page_view: false, anonymize_ip: true });
}

export function track(eventName, metadata) {
  if (!allowed.has(eventName)) return;
  const safe = {};
  for (const [key, value] of Object.entries(metadata || {})) {
    if (!/birth|date|name|query|text/i.test(key) && ["string", "number", "boolean"].includes(typeof value)) safe[key] = value;
  }
  if (window.gtag) window.gtag("event", eventName, safe);
  fetch("/api/events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ event_name: eventName, anonymous_session: sessionId, metadata: safe }),
    keepalive: true
  }).catch(() => {});
}
