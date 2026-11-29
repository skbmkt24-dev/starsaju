const ALLOWED_EVENTS = new Set([
  "page_view", "test_start", "test_complete", "result_share", "celebrity_search",
  "rewarded_ad_request", "rewarded_ad_complete", "rewarded_ad_unavailable", "main_cta_click"
]);
const buckets = new Map();

function json(data, status, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...(extraHeaders || {}) }
  });
}

function secureHeaders(headers) {
  const result = new Headers(headers);
  result.set("x-content-type-options", "nosniff");
  result.set("x-frame-options", "DENY");
  result.set("referrer-policy", "strict-origin-when-cross-origin");
  result.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  result.set("content-security-policy", "default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://securepubads.g.doubleclick.net https://pagead2.googlesyndication.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.googleusercontent.com; connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://securepubads.g.doubleclick.net; frame-src https://googleads.g.doubleclick.net https://tpc.googlesyndication.com; object-src 'none'; base-uri 'self'; form-action 'self'");
  return result;
}

function rateLimited(request) {
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const now = Date.now();
  const bucket = buckets.get(ip);
  if (!bucket || now - bucket.start > 60000) {
    buckets.set(ip, { start: now, count: 1 });
    return false;
  }
  bucket.count += 1;
  return bucket.count > 90;
}

async function searchCelebrities(request, env) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim().slice(0, 30);
  if (!query) return json({ results: [] });
  if (env.DB) {
    const statement = env.DB.prepare("SELECT id,name,gender,birth_date,occupation,wikidata_url,source_url,verification_status,year_pillar,month_pillar,day_pillar,boundary_uncertain FROM celebrities WHERE name LIKE ?1 ORDER BY name LIMIT 20").bind("%" + query + "%");
    const result = await statement.all();
    return json({ results: result.results || [], source: "d1" });
  }
  const assetUrl = new URL("/data/celebrities.json", request.url);
  const asset = await env.ASSETS.fetch(new Request(assetUrl, request));
  const people = await asset.json();
  const normalized = query.toLocaleLowerCase("ko");
  const results = people.filter((person) => person.name.toLocaleLowerCase("ko").includes(normalized)).slice(0, 20);
  return json({ results, source: "static-fallback" });
}

async function recordEvent(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (!ALLOWED_EVENTS.has(body.event_name)) return json({ error: "invalid_event" }, 400);
  const metadata = body.metadata && typeof body.metadata === "object" ? body.metadata : {};
  for (const key of Object.keys(metadata)) {
    if (/birth|date|name|query|text/i.test(key)) delete metadata[key];
  }
  const session = typeof body.anonymous_session === "string" ? body.anonymous_session.slice(0, 64) : null;
  if (env.DB) {
    await env.DB.prepare("INSERT INTO analytics_events(event_name,anonymous_session,metadata_json) VALUES(?1,?2,?3)")
      .bind(body.event_name, session, JSON.stringify(metadata).slice(0, 1000)).run();
  }
  return json({ accepted: true, persisted: Boolean(env.DB) }, 202);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/") && rateLimited(request)) return json({ error: "rate_limited" }, 429, { "retry-after": "60" });
    if (url.pathname === "/api/health") return json({ ok: true, version: env.APP_VERSION, engine: env.ENGINE_VERSION, d1: Boolean(env.DB) });
    if (url.pathname === "/api/celebrities" && request.method === "GET") return searchCelebrities(request, env);
    if (url.pathname === "/api/events" && request.method === "POST") return recordEvent(request, env);
    if (url.pathname.startsWith("/api/")) return json({ error: "not_found" }, 404);
    const response = await env.ASSETS.fetch(request);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: secureHeaders(response.headers) });
  }
};
