/**
 * GET /api/views
 *
 * Живой счётчик просмотров страницы с fallback между двумя бесплатными API.
 * counterapi.dev — поле `count`, abacus.jasoncameron.dev — поле `value`.
 * При ошибке одного API автоматически переключается на другое.
 * Ответ никогда не кэшируется (no-store).
 */

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.end(JSON.stringify(payload));
}

async function fetchWithTimeout(url, { headers = {}, ms = 8000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "personal-page/1.0 (+vercel)", ...headers }
    });
  } finally {
    clearTimeout(timer);
  }
}

// counterapi.dev возвращает { count: N }
async function viaCounterApi(up) {
  const path = up ? "/visits/up" : "/visits";
  const res = await fetchWithTimeout(
    `https://api.counterapi.dev/v1/yumekov-xyz${path}`
  );
  if (!res.ok) throw new Error(`counterapi.dev: HTTP ${res.status}`);
  const data = await res.json();
  return Number(data?.count ?? 0);
}

// abacus.jasoncameron.dev возвращает { value: N }
async function viaAbacus() {
  const res = await fetchWithTimeout(
    "https://abacus.jasoncameron.dev/hit/yumekov.xyz/visits"
  );
  if (!res.ok) throw new Error(`abacus: HTTP ${res.status}`);
  const data = await res.json();
  return Number(data?.value ?? 0);
}

module.exports = async function handler(req, res) {
  const up = String(req.query?.up || "1") === "1";

  let count = null;
  let source = "";
  let lastError = null;

  // пробуем counterapi.dev primero
  try {
    count = await viaCounterApi(up);
    source = "counterapi";
  } catch (e) {
    lastError = e;
  }

  // fallback на abacus
  if (count === null) {
    try {
      count = await viaAbacus();
      source = "abacus";
    } catch (e) {
      lastError = e;
    }
  }

  if (count === null) {
    return send(res, 502, {
      ok: false,
      error: lastError?.message || "Оба счётчика недоступны"
    });
  }

  return send(res, 200, { ok: true, count, source });
};
