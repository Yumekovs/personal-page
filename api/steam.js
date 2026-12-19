/**
 * GET /api/steam?steamid=7656119XXXXXXXXXX
 *
 * Прокси для статуса Steam. Ключ STEAM_API_KEY (если он задан в переменных
 * окружения Vercel) остаётся на сервере и не виден в браузере.
 * Если ключа нет — берём публичные данные из XML-профиля Steam (без ключа).
 *
 * Настройка (необязательно):
 *   Vercel → Project → Settings → Environment Variables → STEAM_API_KEY
 */

const STATE_LABELS = {
  0: "не в сети",
  1: "в сети",
  2: "занят",
  3: "отошёл",
  4: "спит",
  5: "хочет обменяться",
  6: "хочет играть"
};

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  // не кэшируем: статус должен быть свежим при каждом запросе
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.end(JSON.stringify(payload));
}

function decodeEntities(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .trim();
}

function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decodeEntities(m[1]) : "";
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

async function viaWebApi(steamId, key) {
  const url =
    "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/" +
    `?key=${encodeURIComponent(key)}&steamids=${encodeURIComponent(steamId)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Steam Web API: HTTP ${res.status}`);
  const json = await res.json();
  const p = json?.response?.players?.[0];
  if (!p) throw new Error("Steam Web API: профиль не найден");

  const player = {
    name: p.personaname || "Steam",
    avatar: p.avatarfull || p.avatarmedium || "",
    state: Number(p.personastate ?? 0),
    stateLabel: STATE_LABELS[Number(p.personastate ?? 0)] || "не в сети",
    game: p.gameextrainfo || "",
    profileUrl: p.profileurl || `https://steamcommunity.com/profiles/${steamId}`
  };

  // сколько часов наиграно за 2 недели (нужен ключ; при ошибке просто пропускаем)
  try {
    const r2 = await fetchWithTimeout(
      "https://api.steampowered.com/IPlayerService/GetRecentlyPlayedGames/v1/" +
        `?key=${encodeURIComponent(key)}&steamid=${encodeURIComponent(steamId)}&count=0`
    );
    if (r2.ok) {
      const j2 = await r2.json();
      const games = j2?.response?.games || [];
      const mins = games.reduce((sum, g) => sum + (g.playtime_2weeks || 0), 0);
      if (mins > 0) {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        player.hoursLast2Weeks = h ? `${h} ч ${m} мин` : `${m} мин`;
      }
    }
  } catch {
    /* необязательные данные — игнорируем */
  }

  return player;
}

async function viaXmlProfile(steamId) {
  const profileUrl = `https://steamcommunity.com/profiles/${encodeURIComponent(steamId)}`;
  const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36";

  // XML (статус + 2-недельная статистика) и HTML профиля (текущая игра) — параллельно
  const [xmlRes, htmlRes] = await Promise.all([
    fetchWithTimeout(`${profileUrl}/?xml=1`),
    fetchWithTimeout(profileUrl, {
      headers: { "User-Agent": ua, "Accept-Language": "en-US,en;q=0.9" }
    }).catch(() => null)
  ]);

  if (!xmlRes.ok) throw new Error(`Steam XML: HTTP ${xmlRes.status}`);
  const xml = await xmlRes.text();

  if (/<error>/i.test(xml)) {
    throw new Error(`Профиль недоступен: ${tag(xml, "error") || "скрыт или не существует"}`);
  }
  const privacy = tag(xml, "privacyState");
  if (privacy && privacy !== "public") {
    throw new Error("Профиль Steam закрыт (privacyState=" + privacy + ")");
  }

  // --- текущая игра из HTML профиля ---
  let gameName = "";
  let inGame = false;
  if (htmlRes && htmlRes.ok) {
    const html = await htmlRes.text();
    if (/profile_in_game persona in-game/i.test(html) || /profile_in_game_name/i.test(html)) {
      const m = html.match(/profile_in_game_name["']?[^>]*>\s*([\s\S]*?)\s*<\/div>/i);
      if (m) {
        gameName = m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
        inGame = !!gameName;
      }
    }
  }

  // --- часы за 2 недели: сумма <hoursPlayed> в блоке mostPlayedGames ---
  let minutes2w = 0;
  const block = xml.match(/<mostPlayedGames>([\s\S]*?)<\/mostPlayedGames>/i);
  if (block) {
    const re = /<hoursPlayed>\s*([0-9]+(?:\.[0-9]+)?)\s*<\/hoursPlayed>/gi;
    let m;
    while ((m = re.exec(block[1]))) {
      minutes2w += Math.round(parseFloat(m[1]) * 60);
    }
  }

  const online = tag(xml, "onlineState"); // offline | online | in-game
  const state = inGame || online === "in-game" ? 1 : online === "online" ? 1 : 0;

  const player = {
    name: tag(xml, "steamID") || "Steam",
    avatar: tag(xml, "avatarFull"),
    state,
    stateLabel: inGame ? "в игре" : STATE_LABELS[state],
    game: gameName,
    inGame,
    profileUrl
  };

  if (minutes2w > 0) {
    const h = minutes2w / 60;
    player.hoursLast2Weeks = h >= 1 ? `${h.toFixed(1)} ч` : `${minutes2w} мин`;
  } else {
    player.hoursLast2Weeks = "0 ч";
  }
  return player;
}

module.exports = async function handler(req, res) {
  const steamId = String(
    req.query?.steamid || process.env.STEAM_ID || ""
  ).trim();

  if (!/^\d{17}$/.test(steamId)) {
    return send(res, 400, {
      ok: false,
      error: "Укажи корректный SteamID64 (17 цифр), например 76561198000000000"
    });
  }

  const key = (process.env.STEAM_API_KEY || "").trim();
  let player = null;
  let source = "";
  let lastError = null;

  if (key) {
    try {
      player = await viaWebApi(steamId, key);
      source = "web-api";
    } catch (e) {
      lastError = e;
    }
  }

  if (!player) {
    try {
      player = await viaXmlProfile(steamId);
      source = "xml-profile";
    } catch (e) {
      lastError = e;
    }
  }

  if (!player) {
    return send(res, 502, {
      ok: false,
      error: lastError?.message || "Не удалось получить данные Steam"
    });
  }

  return send(res, 200, { ok: true, source, player });
};
