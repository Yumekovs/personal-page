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
  res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=60");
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

async function fetchWithTimeout(url, ms = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "personal-page/1.0 (+vercel)" }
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
  const url = `https://steamcommunity.com/profiles/${encodeURIComponent(steamId)}/?xml=1`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Steam XML: HTTP ${res.status}`);
  const xml = await res.text();

  if (/<error>/i.test(xml)) {
    throw new Error(`Профиль недоступен: ${tag(xml, "error") || "скрыт или не существует"}`);
  }
  const privacy = tag(xml, "privacyState");
  if (privacy && privacy !== "public") {
    throw new Error("Профиль Steam закрыт (privacyState=" + privacy + ")");
  }

  const online = tag(xml, "onlineState"); // offline | online | in-game
  const inGame = /<inGameInfo>/i.test(xml);
  const gameName = inGame ? tag(xml, "gameName") : "";
  const state = inGame ? 1 : online === "online" ? 1 : 0;

  const player = {
    name: tag(xml, "steamID") || "Steam",
    avatar: tag(xml, "avatarFull"),
    state,
    stateLabel: inGame ? "в игре" : STATE_LABELS[state],
    game: gameName,
    profileUrl: `https://steamcommunity.com/profiles/${steamId}`
  };
  const hours = tag(xml, "hoursPlayed2Wk");
  if (hours) player.hoursLast2Weeks = `${hours} ч`;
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
