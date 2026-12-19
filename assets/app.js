/* Логика страницы: рендер конфига + живой статус Discord (Lanyard) и Steam (своя /api/steam).
   Текущая игра берётся из Discord-активности (Lanyard), Steam — запасной источник. */
(() => {
  "use strict";

  const cfg = window.SITE_CONFIG || {};
  const $ = (id) => document.getElementById(id);

  const state = {
    steam: null,        // player из /api/steam
    steamLoading: true,
    steamError: null,
    discordOk: false,   // Discord ответил успешно → игры берём только оттуда
    discordGame: "",    // название игры из активности Discord
    discordStatus: ""
  };

  const ICONS = {
    github: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.8.1-.8.1-.8 1.2.1 1.9 1.3 1.9 1.3 1.1 1.9 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17 4.8 18 5.1 18 5.1c.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5Z"/></svg>',
    telegram: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23.1 3.3 20 20.4c-.2 1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.4-5 9.1-8.2c.4-.4-.1-.6-.6-.2L7.5 12.9 2.7 11.4c-1-.3-1-1 .2-1.5L21.6 2.3c.9-.3 1.7.2 1.5 1Z"/></svg>',
    discord: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.3 4.6A19 19 0 0 0 15.6 3l-.3.7c1.7.4 3.2 1 4.5 1.9a15 15 0 0 0-4.4-1.4 15 15 0 0 0-3.2-.1h-.4c-1.1 0-2.3.2-3.4.5A15 15 0 0 0 4.2 5.6c1.4-1 3-1.6 4.7-2L8.6 3a19 19 0 0 0-4.8 1.6C1.5 8.4.8 12.4 1 16.3a19 19 0 0 0 5.7 2.9l.8-1.3c-.7-.3-1.4-.6-2-1l.5-.4a13.5 13.5 0 0 0 11.9 0l.5.4c-.6.4-1.3.7-2 1l.8 1.3a19 19 0 0 0 5.7-2.9c.3-4.5-.6-8.5-2.6-11.7ZM8.4 14.2c-1 0-1.9-.9-1.9-2s.8-2 1.9-2c1 0 1.9.9 1.9 2s-.9 2-1.9 2Zm7.2 0c-1 0-1.9-.9-1.9-2s.8-2 1.9-2c1 0 1.9.9 1.9 2s-.8 2-1.9 2Z"/></svg>',
    steam: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-9.96 9.14l5.36 2.22a2.83 2.83 0 0 1 1.6-.49h.14l2.39-3.46v-.05a3.78 3.78 0 1 1 3.78 3.78h-.09l-3.4 2.43v.12a2.84 2.84 0 0 1-5.62.6L2.6 14.7A10 10 0 1 0 12 2Zm-4.3 15.2-1.23-.51a2.13 2.13 0 0 0 3.9-.65 2.13 2.13 0 0 0-2.8-2.02l1.27.53a1.57 1.57 0 1 1-1.23 2.9l.09-.25Zm7.55-5.03a2.52 2.52 0 1 0 0-5.04 2.52 2.52 0 0 0 0 5.04Zm0-.62a1.9 1.9 0 1 1 0-3.8 1.9 1.9 0 0 1 0 3.8Z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>'
  };

  const DISCORD_LABELS = {
    online: "в сети",
    idle: "неактивен",
    dnd: "не беспокоить",
    offline: "не в сети"
  };

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );

  /* ---------- статичная часть ---------- */
  function renderStatic() {
    document.title = cfg.name ? `${cfg.name} — personal page` : "personal page";

    const name = cfg.name || "без имени";
    $("name").textContent = name;
    $("handle").textContent = cfg.handle || "";
    $("tagline").textContent = cfg.tagline || "";
    $("footer-name").textContent = cfg.footerName || name;

    const av = $("avatar");
    if (cfg.avatar) {
      av.style.backgroundImage = `url("${cfg.avatar}")`;
      av.textContent = "";
    } else {
      av.textContent = name.trim().charAt(0).toUpperCase();
    }

    $("links").innerHTML = (cfg.links || [])
      .map(
        (l) => `<a class="link" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
          <span class="link__icon">${ICONS[l.icon] || ICONS.link}</span>
          <span class="link__text">
            <span class="link__label">${esc(l.label)}</span>
            ${l.handle ? `<span class="link__handle">${esc(l.handle)}</span>` : ""}
          </span>
          <span class="link__arrow">↗</span>
        </a>`
      )
      .join("");
  }

  function setStatus(el, kind, text) {
    el.className = "status status--" + kind;
    el.innerHTML = `<i></i><span>${esc(text)}</span>`;
  }

  /* ---------- Discord через Lanyard ---------- */
  async function loadDiscord() {
    const card = $("discord-card");
    const body = $("discord-body");
    const st = $("discord-status");

    if (!cfg.discordId) {
      setStatus(st, "offline", "не настроен");
      body.innerHTML = `<p class="muted">Укажи <code>discordId</code> в <code>assets/config.js</code>, чтобы видеть живой статус.</p>`;
      card.removeAttribute("aria-busy");
      return;
    }

    try {
      const res = await fetch(
        `https://api.lanyard.rest/v1/users/${encodeURIComponent(cfg.discordId)}?_=${Date.now()}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!json.success) {
        const err = new Error(json.error?.message || "Lanyard error");
        err.code = json.error?.code;
        throw err;
      }

      const d = json.data;
      const user = d.discord_user || {};
      const status = d.discord_status || "offline";
      setStatus(st, status, DISCORD_LABELS[status] || status);

      const avatar = user.avatar
        ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${user.avatar.startsWith("a_") ? "gif" : "png"}?size=128`
        : `https://cdn.discordapp.com/embed/avatars/0.png`;

      const activities = d.activities || [];
      const activity = activities.find((a) => a.type !== 4); // всё, кроме custom status
      const playing = activities.find((a) => a.type === 0);  // «играет в …»
      const spotify = d.listening_to_spotify ? d.spotify : null;

      // игра из Discord → для карточки Steam
      const prevGame = state.discordGame;
      state.discordOk = true;
      state.discordStatus = status;
      state.discordGame = playing?.name || "";
      if (prevGame !== state.discordGame) renderSteam();

      let html = `<div class="who">
        <img class="who__pic" src="${esc(avatar)}" alt="" loading="lazy" />
        <div class="who__meta">
          <div class="who__name">${esc(user.global_name || user.username || "Discord")}</div>
          <div class="who__sub">@${esc(user.username || "—")}</div>
        </div>
      </div>`;

      if (spotify) {
        const total = (spotify.timestamps?.end || 0) - (spotify.timestamps?.start || 0);
        const passed = Date.now() - (spotify.timestamps?.start || Date.now());
        const pct = total > 0 ? Math.min(100, Math.max(0, (passed / total) * 100)) : 0;
        html += `<div class="spotify">
          <div class="spotify__row">
            <img class="spotify__cover" src="${esc(spotify.album_art_url)}" alt="" loading="lazy" />
            <div style="min-width:0">
              <div class="spotify__title">${esc(spotify.song)}</div>
              <div class="spotify__artist">${esc((spotify.artists || []).join(", "))}</div>
            </div>
          </div>
          <div class="bar"><span style="width:${pct.toFixed(1)}%"></span></div>
        </div>`;
      } else if (activity) {
        html += `<div class="line"><span class="line__key">${esc(activity.name)}</span>
          <span class="line__val">${esc(activity.details || activity.state || "активность")}</span></div>`;
      } else {
        html += `<p class="small">${status === "offline" ? "Сейчас офлайн." : "Ничем не занят."}</p>`;
      }

      body.innerHTML = html;
    } catch (e) {
      state.discordOk = false;
      state.discordGame = "";
      state.discordStatus = "";
      renderSteam();
      setStatus(st, "offline", "нет данных");
      const msg =
        e.code === "user_not_monitored"
          ? `Зайди на сервер <a href="https://discord.gg/lanyard" target="_blank" rel="noopener noreferrer">discord.gg/lanyard</a>, и статус появится здесь автоматически.`
          : "Не удалось получить статус. Проверь, что Discord ID верный.";
      body.innerHTML = `<p class="muted">${msg}</p>`;
      console.warn("[discord]", e);
    } finally {
      card.removeAttribute("aria-busy");
    }
  }

  /* ---------- Steam-карточка ----------
     Игра и статус: приоритет у Discord (Lanyard), Steam — запасной вариант.
     Часы/профиль/аватар: /api/steam. */
  function renderSteam() {
    const card = $("steam-card");
    const body = $("steam-body");
    const st = $("steam-status");

    if (!cfg.steamId) {
      setStatus(st, "offline", "не настроен");
      body.innerHTML = `<p class="muted">Укажи <code>steamId</code> (SteamID64) в <code>assets/config.js</code>.</p>`;
      card.removeAttribute("aria-busy");
      return;
    }

    const p = state.steam;
    const useDiscord = state.discordOk && !!cfg.discordId;
    const game = useDiscord ? state.discordGame : (p?.game || "");
    const inGame = !!game;

    if (!p && !inGame) {
      if (state.steamLoading) {
        setStatus(st, "idle", "проверяю");
        body.innerHTML = `<p class="muted">Загружаю статус…</p>`;
      } else {
        setStatus(st, "offline", "нет данных");
        body.innerHTML = `<p class="muted">Не удалось получить статус Steam. Проверь SteamID и что профиль публичный.</p>`;
      }
      card.removeAttribute("aria-busy");
      return;
    }

    // Онлайн-статус — по самому Steam (Discord лишь источник игры),
    // иначе карточка Steam светится «в сети», пока открыт Discord.
    const steamOnline = p?.state === 1;
    const online = inGame || steamOnline;

    let statusText;
    let sub;
    if (inGame) {
      statusText = "в игре";
      sub = useDiscord ? "в игре · Discord" : "в игре · Steam";
    } else {
      statusText = p?.stateLabel || (steamOnline ? "в сети" : "не в сети");
      sub = `${statusText} · Steam`;
    }
    setStatus(st, online ? "online" : "offline", statusText);

    const avatar = p?.avatar || "";
    const name = p?.name || "Steam";

    let html = `<div class="who">
      ${avatar ? `<img class="who__pic" src="${esc(avatar)}" alt="" loading="lazy" />` : ""}
      <div class="who__meta">
        <div class="who__name">${esc(name)}</div>
        <div class="who__sub">${esc(sub)}</div>
      </div>
    </div>`;

    if (inGame) {
      html += `<span class="pill pill--play">▶ ${esc(game)}</span>`;
    }

    if (p?.hoursLast2Weeks) {
      html += `<div class="line"><span class="line__key">за 2 недели</span>
        <span class="line__val">${esc(p.hoursLast2Weeks)}</span></div>`;
    }

    if (p?.profileUrl) {
      html += `<div class="line"><span class="line__key">профиль</span>
        <span class="line__val"><a href="${esc(p.profileUrl)}" target="_blank" rel="noopener noreferrer">открыть ↗</a></span></div>`;
    }

    body.innerHTML = html;
    card.removeAttribute("aria-busy");
  }

  async function loadSteam() {
    if (!cfg.steamId) {
      renderSteam();
      return;
    }
    try {
      const res = await fetch(
        `/api/steam?steamid=${encodeURIComponent(cfg.steamId)}&_=${Date.now()}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "steam error");
      state.steam = json.player;
      state.steamError = null;
    } catch (e) {
      state.steamError = e;
      console.warn("[steam]", e);
    } finally {
      state.steamLoading = false;
      renderSteam();
    }
  }

  /* ---------- GitHub: публичная статистика ---------- */
  function plural(n, one, few, many) {
    const a = Math.abs(n) % 100;
    const b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
  }

  async function loadGithub() {
    const card = $("github-card");
    const body = $("github-body");
    if (!card || !body) return;

    const user = String(cfg.githubUser || "").trim();
    if (!user) {
      card.hidden = true;
      return;
    }

    let u = null;
    try {
      const res = await fetch(`https://api.github.com/users/${encodeURIComponent(user)}`, {
        cache: "no-store",
        headers: { Accept: "application/vnd.github+json" }
      });
      if (!res.ok) throw new Error("GitHub API: HTTP " + res.status);
      u = await res.json();
    } catch (e) {
      console.warn("[github]", e);
    }

    const login = u?.login || user;
    const url = u?.html_url || `https://github.com/${encodeURIComponent(user)}`;
    const avatar = u?.avatar_url || "";
    const repos = Number(u?.public_repos ?? 0);
    const followers = Number(u?.followers ?? 0);
    const stats = u
      ? `${repos} ${plural(repos, "репозиторий", "репозитория", "репозиториев")} · ` +
        `${followers} ${plural(followers, "подписчик", "подписчика", "подписчиков")}`
      : "публичная статистика недоступна";

    body.innerHTML = `<div class="gh">
      <div class="who">
        ${avatar ? `<img class="who__pic who__pic--round" src="${esc(avatar)}" alt="" loading="lazy" />` : ""}
        <div class="who__meta">
          <div class="who__name">@${esc(login)}</div>
          <div class="who__sub">${esc(stats)}</div>
        </div>
      </div>
      <a class="gh__btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">open GitHub ↗</a>
    </div>`;
    card.removeAttribute("aria-busy");
  }

  /* ---------- запуск ---------- */
  const stamp = $("updated-at");
  const markUpdated = () => {
    if (stamp) stamp.textContent = "обновлено " + new Date().toLocaleTimeString("ru-RU");
  };

  let busy = false;
  async function refreshAll(force) {
    if (busy && !force) return;
    busy = true;
    try {
      await Promise.allSettled([loadDiscord(), loadSteam()]);
      markUpdated();
    } finally {
      busy = false;
    }
  }

  renderStatic();
  renderSteam();
  loadGithub();
  refreshAll(true);

  // автообновление статусов каждые 20 секунд
  setInterval(() => refreshAll(false), 20_000);

  // и сразу при возврате на вкладку / фокусе / восстановлении сети
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshAll(false);
  });
  window.addEventListener("focus", () => refreshAll(false));
  window.addEventListener("online", () => refreshAll(false));
})();
