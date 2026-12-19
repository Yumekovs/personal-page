/**
 * GET /api/icon?q=game+name
 *
 * Ищет иконку/обложку игры по названию:
 * 1. Сначала — Steam Store Search API (store.steampowered.com/api/storesearch/)
 *    Возвращает items[0].tiny_image (капсула 92x43) или header.jpg (460x215)
 * 2. Если в Steam нет — парсит Bing Images (html-скрап)
 *    Возвращает первый murl / img src из результатов поиска "game icon"
 */

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800"); // кэш на сутки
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

/**
 * Поиск в Steam Store.
 * Возвращает { url: string } или null.
 */
async function searchSteamStore(query) {
  const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(query)}&l=english&cc=US`;
  const res = await fetchWithTimeout(url, { ms: 6000 });
  if (!res.ok) return null;
  const json = await res.json();
  const item = json?.items?.[0];
  if (!item) return null;

  // tiny_image — маленькая капсула (92x43), header.jpg — большая (460x215)
  // tiny_image лучше для иконки 44x44
  const img = item.tiny_image || (item.id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${item.id}/header.jpg` : null);
  if (img) return { url: img };
  return null;
}

/**
 * Парсинг Bing Images (html-скрап).
 * Возвращает { url: string } или null.
 */
async function searchBingImages(query) {
  const url = `https://www.bing.com/images/search?q=${encodeURIComponent(query + " game icon")}&form=HDRSC2&first=1&tsc=ImageBasicHover`;
  const res = await fetchWithTimeout(url, {
    ms: 8000,
    headers: {
      "Accept-Language": "en-US,en;q=0.9",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
    }
  });
  if (!res.ok) return null;
  const html = await res.text();

  // Bing кладёт murl в атрибут data-m или в JSON внутри <a class="iusc" m="...">
  // Паттерн: m="{\"murl\":\"https://...\",\"turl\":\"...\"}"
  const murlMatches = html.match(/"murl"\s*:\s*"([^"]+)"/g);
  if (murlMatches && murlMatches.length > 0) {
    // Берём первый валидный URL
    for (const m of murlMatches) {
      try {
        const urlMatch = m.match(/"murl"\s*:\s*"([^"]+)"/);
        if (urlMatch) {
          const u = urlMatch[1].replace(/\\u0026/g, "&").replace(/\\/g, "");
          if (u.startsWith("http")) return { url: u };
        }
      } catch {
        continue;
      }
    }
  }

  // Фоллбэк: ищем обычный <img src="..."> в результатах
  const imgMatches = html.match(/<img[^>]+src=["']([^"']+)["']/gi);
  if (imgMatches) {
    for (const m of imgMatches) {
      const srcMatch = m.match(/src=["']([^"']+)["']/i);
      if (srcMatch) {
        const u = srcMatch[1];
        if (u.startsWith("http") && !u.includes("svg") && !u.includes("bing.com") && !u.includes("microsoft.com")) {
          return { url: u };
        }
      }
    }
  }

  return null;
}

module.exports = async function handler(req, res) {
  const q = String(req.query?.q || "").trim();

  if (!q) {
    return send(res, 400, { ok: false, error: "Query parameter 'q' is required" });
  }

  // 1. Steam Store
  let result = await searchSteamStore(q);
  if (result) {
    return send(res, 200, { ok: true, source: "steam", ...result });
  }

  // 2. Bing Images
  result = await searchBingImages(q);
  if (result) {
    return send(res, 200, { ok: true, source: "bing", ...result });
  }

  // Ничего не нашли
  return send(res, 200, { ok: true, source: "none", url: null });
};