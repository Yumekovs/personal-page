/* Логика страницы: рендер конфига + живой статус Discord (Lanyard) и Steam (своя /api/steam).
   Текущая игра берётся из Discord-активности (Lanyard), Steam — запасной источник. */
(() => {
  "use strict";

  const cfg = window.SITE_CONFIG || {};
  const $ = (id) => document.getElementById(id);

  // --- Animation Manager: central control for all rAF loops ---
  // Caps FPS to ~30, pauses on hidden tab, cleans up on unload
  const AnimationManager = (() => {
    const loops = new Map(); // id -> { fn, lastTime, targetFPS, running }
    let paused = false;
    let animationId = 0;

    function tick(now) {
      if (paused) {
        animationId = requestAnimationFrame(tick);
        return;
      }
      for (const [, loop] of loops) {
        if (!loop.running) continue;
        const targetFrameTime = 1000 / loop.targetFPS;
        if (now - loop.lastTime >= targetFrameTime) {
          const dt = Math.min(0.05, Math.max(0, (now - loop.lastTime) / 1000));
          loop.lastTime = now;
          try { loop.fn(dt, now); } catch (e) { console.error("[AnimationManager]", e); }
        }
      }
      animationId = requestAnimationFrame(tick);
    }

    // Start the central ticker
    animationId = requestAnimationFrame(tick);

    return {
      /**
       * @param {string} id - unique identifier for this loop
       * @param {Function} fn - function(dt, now) to call each frame
       * @param {number} [targetFPS=30] - target FPS (default 30)
       */
      add(id, fn, targetFPS = 30) {
        if (loops.has(id)) this.remove(id);
        loops.set(id, { fn, lastTime: performance.now(), targetFPS, running: true });
      },
      remove(id) {
        loops.delete(id);
      },
      pause(id) {
        const loop = loops.get(id);
        if (loop) loop.running = false;
      },
      resume(id) {
        const loop = loops.get(id);
        if (loop) { loop.running = true; loop.lastTime = performance.now(); }
      },
      pauseAll() { paused = true; },
      resumeAll() { paused = false; },
      destroy() {
        cancelAnimationFrame(animationId);
        loops.clear();
      }
    };
  })();

  // Pause all animations when tab is hidden, resume when visible
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) AnimationManager.pauseAll();
    else AnimationManager.resumeAll();
  });

  // Cleanup on page unload
  window.addEventListener("pagehide", () => AnimationManager.destroy());

  // Helper: cap devicePixelRatio at 1.5 for performance
  const getDPR = () => Math.min(1.5, window.devicePixelRatio || 1);

  const state = {
    steam: null,
    steamLoading: true,
    steamError: null,
    discordOk: false,
    discordGame: "",
    discordStatus: ""
  };

  const ICONS = {
    github: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.8.1-.8.1-.8 1.2.1 1.9 1.3 1.9 1.3 1.1 1.9 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17 4.8 18 5.1 18 5.1c.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5Z"/></svg>',
    telegram: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23.1 3.3 20 20.4c-.2 1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.4-5 9.1-8.2c.4-.4-.1-.6-.6-.2L7.5 12.9 2.7 11.4c-1-.3-1-1 .2-1.5L21.6 2.3c.9-.3 1.7.2 1.5 1Z"/></svg>',
    discord: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.3 4.6A19 19 0 0 0 15.6 3l-.3.7c1.7.4 3.2 1 4.5 1.9a15 15 0 0 0-4.4-1.4 15 15 0 0 0-3.2-.1h-.4c-1.1 0-2.3.2-3.4.5A15 15 0 0 0 4.2 5.6c1.4-1 3-1.6 4.7-2L8.6 3a19 19 0 0 0-4.8 1.6C1.5 8.4.8 12.4 1 16.3a19 19 0 0 0 5.7 2.9l.8-1.3c-.7-.3-1.4-.6-2-1l.5-.4a13.5 13.5 0 0 0 11.9 0l.5.4c-.6.4-1.3.7-2 1l.8 1.3a19 19 0 0 0 5.7-2.9c.3-4.5-.6-8.5-2.6-11.7ZM8.4 14.2c-1 0-1.9-.9-1.9-2s.8-2 1.9-2c1 0 1.9.9 1.9 2s-.9 2-1.9 2Zm7.2 0c-1 0-1.9-.9-1.9-2s.8-2 1.9-2c1 0 1.9.9 1.9 2s-.8 2-1.9 2Z"/></svg>',
    steam: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-9.96 9.14l5.36 2.22a2.83 2.83 0 0 1 1.6-.49h.14l2.39-3.46v-.05a3.78 3.78 0 1 1 3.78 3.78h-.09l-3.4 2.43v.12a2.84 2.84 0 0 1-5.62.6L2.6 14.7A10 10 0 1 0 12 2Zm-4.3 15.2-1.23-.51a2.13 2.13 0 0 0 3.9-.65 2.13 2.13 0 0 0-2.8-2.02l1.27.53a1.57 1.57 0 1 1-1.23 2.9l.09-.25Zm7.55-5.03a2.52 2.52 0 1 0 0-5.04 2.52 2.52 0 0 0 0 5.04Zm0-.62a1.9 1.9 0 1 1 0-3.8 1.9 1.9 0 0 1 0 3.8Z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>',
    gamepad: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2C21.1 5.4 19.6 4 17.7 4H6.3C4.4 4 2.9 5.4 2.4 7.2L1 14.6c-.4 2 1.1 3.9 3.2 3.9.9 0 1.8-.4 2.4-1.1L8.5 15h7l1.9 2.4c.6.7 1.5 1.1 2.4 1.1 2.1 0 3.6-1.9 3.2-3.9l-1.4-7.4ZM9 11.5H7.5V13h-1.5v-1.5H4.5v-1.5H6V8.5h1.5V10H9v1.5Zm7.5.5c-.6 0-1.1-.5-1.1-1.1s.5-1.1 1.1-1.1 1.1.5 1.1 1.1-.5 1.1-1.1 1.1Zm2-2.5c-.6 0-1.1-.5-1.1-1.1s.5-1.1 1.1-1.1 1.1.5 1.1 1.1-.5 1.1-1.1 1.1Z"/></svg>',
    // заглушка «неизвестная игра» — белый ? в круге с точками по углам (как в Discord)
    question: '<svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="44" height="44" rx="12" fill="#1a1a2e"/><circle cx="22" cy="22" r="18" stroke="#3a3a5a" stroke-width="1.5"/><text x="22" y="29" text-anchor="middle" font-family="system-ui, sans-serif" font-size="20" font-weight="600" fill="#888">?</text><circle cx="8" cy="8" r="2.5" fill="#3a3a5a"/><circle cx="36" cy="8" r="2.5" fill="#3a3a5a"/><circle cx="8" cy="36" r="2.5" fill="#3a3a5a"/><circle cx="36" cy="36" r="2.5" fill="#3a3a5a"/></svg>'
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
        (l) => `<a class="link link--${esc(l.icon || "link")}" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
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

  // иконка активности: ассет приложения Discord, если Lanyard его отдаёт
  function activityIconURL(act) {
    const asset = act?.assets?.largeImage || act?.assets?.large_image;
    if (!asset || asset.startsWith("spotify:")) return "";
    if (/^https?:\/\//i.test(asset)) return asset;
    const appId = act?.applicationId || act?.application_id;
    if (asset.startsWith("mp:") && appId) {
      return `https://cdn.discordapp.com/app-assets/${appId}/${asset.slice(3)}.png`;
    }
    // snowflake или неизвестный формат — запасная иконка приложения
    if (appId) return `https://dcdn.dstn.to/app-icons/${appId}.webp`;
    return "";
  }

  // «1:02:03» после часа, иначе «4:32» — как в таймере Discord
  function formatElapsed(startMs) {
    const pad = (n) => String(n).padStart(2, "0");
    let s = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    const h = Math.floor(s / 3600);
    s -= h * 3600;
    const m = Math.floor(s / 60);
    s -= m * 60;
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  // время текущей активности в карточке Discord и единый тик таймера
  let dactStart = 0;
  let dactTimer = 0;

  async function loadDiscord() {
    const card = $("discord-card");
    const body = $("discord-body");
    const st = $("discord-status");

    // сброс старого единого таймера перед повторным запуском
    if (dactTimer) clearInterval(dactTimer);
    dactTimer = 0;

    if (!cfg.discordId) {
      dactStart = 0;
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
      // фильтруем Steam-активности: они должны жить только в Steam-карточке
      const nonSteamActivities = activities.filter((a) => a.platform !== "steam");
      const activity = nonSteamActivities.find((a) => a.type !== 4); // всё, кроме custom status
      const playing = nonSteamActivities.find((a) => a.type === 0);  // «играет в …» (не Steam)
      const spotify = d.listening_to_spotify ? d.spotify : null;

      // сброс времени старта, если нет активности
      if (!spotify && !activity) dactStart = 0;

      // игра из Discord (не Steam) — только для Discord-карточку
      const prevGame = state.discordGame;
      state.discordOk = true;
      state.discordStatus = status;
      state.discordGame = playing?.name || "";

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
        const appId = activity.application_id || activity.applicationId || "";
        const icon = activityIconURL(activity);
        const sub = [activity.details, activity.state].filter(Boolean).join(" · ");
        dactStart = Number(activity.timestamps?.start) || Date.now();

        // если иконки нет от Discord — подгружаем по названию через /api/icon
        let iconHtml = "";
        if (icon) {
          iconHtml = `<img src="${esc(icon)}" alt="" loading="lazy" />`;
        } else {
          // запрашиваем иконку асинхронно после рендера (чтобы не блокировать)
          // здесь рендерим placeholder, который заменится при успехе
          iconHtml = `<span class="dact__icon-fallback" data-game="${esc(activity.name)}">${ICONS.question}</span>`;
        }

        html += `<div class="dact">
          <div class="dact__label">Играет в</div>
          <div class="dact__row">
            <span class="dact__icon" data-app="${esc(appId)}">${iconHtml}</span>
            <span class="dact__info">
              <span class="dact__name">${esc(activity.name)}</span>
              ${sub ? `<span class="dact__sub">${esc(sub)}</span>` : ""}
              <span class="dact__timer">${ICONS.gamepad}<b id="dact-time">${formatElapsed(dactStart)}</b></span>
            </span>
          </div>
        </div>`;

        // если иконки не было — подгружаем и заменяем
        if (!icon) {
          queueMicrotask(() => {
            const fallbackEl = body.querySelector(".dact__icon-fallback[data-game]");
            if (!fallbackEl) return;
            const gameName = fallbackEl.dataset.game;
            fetch(`/api/icon?q=${encodeURIComponent(gameName)}`, { cache: "no-store" })
              .then(r => r.json())
              .then(data => {
                if (data?.ok && data.url) {
                  fallbackEl.outerHTML = `<img src="${esc(data.url)}" alt="" loading="lazy" onerror="this.onerror=null; this.outerHTML='${ICONS.question}';" />`;
                } else {
                  fallbackEl.outerHTML = ICONS.question;
                }
              })
              .catch(() => {
                fallbackEl.outerHTML = ICONS.question;
              });
          });
        }
      }

      body.innerHTML = html;

      // единый тик таймера «Играет в»: каждую секунду пересчитывает и обновляет текст
      const tickDiscordTimer = () => {
        const el = document.getElementById("dact-time");
        if (el && Number.isFinite(dactStart) && dactStart > 0) {
          el.textContent = formatElapsed(dactStart);
        }
      };
      tickDiscordTimer();
      dactTimer = setInterval(tickDiscordTimer, 1000);
    } catch (e) {
      state.discordOk = false;
      state.discordGame = "";
      state.discordStatus = "";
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
     Игра и статус ТОЛЬКО из Steam API (/api/steam).
     Никакого фоллбэка на Discord. */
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
    const game = p?.game || "";
    const inGame = !!game;
    const steamOnline = p?.state === 1;
    const online = inGame || steamOnline;

    if (!p) {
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

    let statusText;
    let sub;
    if (inGame) {
      statusText = "в игре";
      sub = "в игре · Steam";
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

    // кэшируем ответ GitHub на 10 минут (лимит без токена — 60 запросов/час на IP);
    // при ошибке показываем последние удачные данные, если они есть
    const GH_KEY = "yk_gh_" + user;
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(GH_KEY) || "null"); } catch (e) { cached = null; }
    let u = null;
    if (cached && cached.u && Date.now() - Number(cached.at || 0) < 10 * 60 * 1000) {
      u = cached.u;
    } else {
      try {
        const res = await fetch(`https://api.github.com/users/${encodeURIComponent(user)}`, {
          cache: "no-store",
          headers: { Accept: "application/vnd.github+json" }
        });
        if (!res.ok) throw new Error("GitHub API: HTTP " + res.status);
        u = await res.json();
        try { localStorage.setItem(GH_KEY, JSON.stringify({ at: Date.now(), u })); } catch (e) { /* приватный режим */ }
      } catch (e) {
        console.warn("[github]", e);
        if (cached && cached.u) u = cached.u;
      }
    }

    const login = u?.login || user;
    const url = u?.html_url || `https://github.com/${encodeURIComponent(user)}`;
    // аватар тянется с github.com/<user>.png даже без API
    const avatar = u?.avatar_url || `https://github.com/${encodeURIComponent(user)}.png?size=160`;
    const fb = cfg.githubFallback || null;
    const repos = Number(u?.public_repos ?? fb?.repos ?? 0);
    const followers = Number(u?.followers ?? fb?.followers ?? 0);
    const stats = u || fb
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

  /* ---------- live views counter ---------- */
  async function initViewsCounter() {
    const badge = $("views-badge");
    const countEl = $("views-count");
    if (!badge || !countEl) return;

    let count = null;
    const viewed = sessionStorage.getItem("viewed");

    try {
      if (viewed) {
        // уже засчитан в этой сессии — читаем текущее значение без инкремента
        const res = await fetch(
          "https://api.counterapi.dev/v1/yumekov-xyz/visits",
          { cache: "no-store" }
        );
        const data = await res.json();
        count = data?.count;
      } else {
        // первый просмотр в сессии — инкрементируем
        const res = await fetch(
          "https://api.counterapi.dev/v1/yumekov-xyz/visits/up",
          { cache: "no-store" }
        );
        const data = await res.json();
        count = data?.count;
        sessionStorage.setItem("viewed", "1");
      }
    } catch (e) {
      // API недоступно — плашка остаётся скрытой
      console.warn("[views]", e);
      return;
    }

    if (Number.isFinite(count)) {
      countEl.textContent = String(count).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
      badge.removeAttribute("hidden");
    }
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
  initViewsCounter();

  // автообновление статусов каждые 20 секунд
  setInterval(() => refreshAll(false), 20_000);

  // и сразу при возврате на вкладку / фокусе / восстановлении сети
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      refreshAll(false);
      const el = document.getElementById("dact-time");
      if (el && Number.isFinite(dactStart) && dactStart > 0) {
        el.textContent = formatElapsed(dactStart);
      }
    }
  });
  window.addEventListener("focus", () => refreshAll(false));
  window.addEventListener("online", () => refreshAll(false));

  /* ---------- сезонное оформление ---------- */
  const SEASONS = ["winter", "spring", "summer", "autumn"];
  const REDUCED =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // мобильные/сенсорные экраны: отключаем тяжёлую анимацию ради плавности
  const TOUCH =
    (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
    (window.matchMedia && window.matchMedia("(max-width: 820px)").matches);

  function detectSeason() {
    const fromCfg = String(cfg.season || "auto").toLowerCase();
    if (SEASONS.includes(fromCfg)) return fromCfg;
    const qp = new URLSearchParams(location.search).get("season");
    if (SEASONS.includes(qp)) return qp;
    const m = new Date().getMonth(); // 0..11
    if (m === 11 || m <= 1) return "winter"; // дек–фев
    if (m <= 4) return "spring";             // мар–май
    if (m <= 7) return "summer";             // июн–авг
    return "autumn";                         // сен–ноя
  }

  /* ---------- зима: гирлянда, лампочки и кот-электрик (в духе Showcase Maker) ---------- */
  function initGarland() {
    const TAU = Math.PI * 2;
    const SWAG = 124;          // ширина одной «провисшей» секции провода
    const SAG = 8;             // провисание
    const WIRE_Y = 12;         // высота крепления провода
    const PER_SWAG = 3;        // лампочек на секцию
    const COLORS = ["255,72,82", "46,224,104", "255,198,60", "70,150,255"];
    const FEET_Y = 126;        // линия лап кота на канвасе
    const CAT_H = 146;         // высота канваса
    const SCALE = 0.95;        // масштаб кота
    const MOUTH = { x: 11.5, y: 5.5 }; // рот относительно центра головы
    const CROUCH = 0.12, AIR = 0.46, LAND = 0.16;

    const box = document.createElement("div");
    box.className = "garland";
    box.setAttribute("aria-hidden", "true");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "garland__wire");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "#2b3445");
    path.setAttribute("stroke-width", "2");
    svg.appendChild(path);
    box.appendChild(svg);
    const canvas = document.createElement("canvas");
    canvas.className = "garland__canvas";
    box.appendChild(canvas);
    document.body.appendChild(box);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // --- звуки: тихий «пок» стекла и нежный звон, когда кот вешает новую лампочку ---
    let audio = null;
    function ac() {
      try {
        if (!audio) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          audio = new AC();
        }
        if (audio.state === "suspended") audio.resume();
        return audio;
      } catch (e) { return null; }
    }
    function tone(a, freq, at, dur, peak, pan, type) {
      const t0 = a.currentTime + at;
      const o = a.createOscillator(), g = a.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      let dest = a.destination;
      if (a.createStereoPanner) {
        const p = a.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, pan || 0));
        p.connect(a.destination);
        dest = p;
      }
      o.connect(g); g.connect(dest);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }
    function playPop(pan) {
      const a = ac(); if (!a) return;
      try {
        const now = a.currentTime + 0.01;
        const n = Math.floor(a.sampleRate * 0.045);
        const buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
        const src = a.createBufferSource(); src.buffer = buf;
        const bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1500; bp.Q.value = 1.1;
        const pg = a.createGain(); pg.gain.value = 0.55;
        src.connect(bp); bp.connect(pg); pg.connect(a.destination); src.start(now);
        const body = a.createOscillator(), bg = a.createGain();
        body.frequency.setValueAtTime(430, now);
        body.frequency.exponentialRampToValueAtTime(150, now + 0.06);
        bg.gain.setValueAtTime(0.14, now);
        bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
        body.connect(bg); bg.connect(a.destination); body.start(now); body.stop(now + 0.1);
        const f = 2200 + Math.random() * 500;
        tone(a, f, 0.012, 0.32, 0.085, pan);
        tone(a, f * 2.34, 0.012, 0.2, 0.035, pan);
        for (let i = 0; i < 4; i++) {
          tone(a, 3000 + Math.random() * 2600, 0.14 + i * 0.055, 0.07, 0.03, pan + (Math.random() - 0.5) * 0.5);
        }
      } catch (e) { /* без звука тоже хорошо */ }
    }
    function playChime(pan) {
      const a = ac(); if (!a) return;
      try {
        tone(a, 1318, 0, 0.22, 0.045, pan);
        tone(a, 1976, 0.06, 0.28, 0.035, pan);
        tone(a, 2637, 0.12, 0.3, 0.022, pan);
      } catch (e) { /* ignore */ }
    }

    // --- состояние ---
    const broken = new Set(); // индексы перегоревших лампочек (переживают resize)
    const state = { W: 0, bulbs: [] };
    const cat = {
      x: 0, dir: 1, targetX: null, speed: 0, then: null,
      jump: null, fixBulb: null, fixDir: 1, carry: null,
      phase: 0, clock: 0, look: 0, lookTarget: 0, lookUntil: 0,
      idleUntil: 0, live: false
    };
    const shards = [], flashes = [];
    let nextBurn = 0;

    function layout() {
      const W = Math.max(320, document.documentElement.clientWidth || window.innerWidth || 320);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      state.W = W;
      const n = Math.ceil(W / SWAG) + 1;
      const wireW = n * SWAG;
      svg.setAttribute("width", wireW);
      svg.setAttribute("height", 48);
      let d = "";
      for (let i = 0; i < n; i++) {
        const x = i * SWAG;
        d += "M" + x + " " + WIRE_Y + "Q" + (x + SWAG / 2) + " " + (WIRE_Y + 2 * SAG) + " " + (x + SWAG) + " " + WIRE_Y;
      }
      path.setAttribute("d", d);
      for (const b of state.bulbs) b.el.remove();
      state.bulbs = [];
      const frag = document.createDocumentFragment();
      let idx = 0;
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < PER_SWAG; k++, idx++) {
          const t = (k + 0.5) / PER_SWAG;
          const x = i * SWAG + SWAG * t;
          if (x > W - 6 || x < 16) continue;
          const wy = WIRE_Y + 4 * SAG * t * (1 - t);
          const el = document.createElement("button");
          el.type = "button";
          el.tabIndex = -1;
          el.className = "garland__bulb";
          el.style.left = x.toFixed(2) + "px";
          el.style.top = wy.toFixed(2) + "px";
          el.style.setProperty("--tilt", ((0.5 - t) * -22).toFixed(1) + "deg");
          el.style.setProperty("--d", (-(idx % 48) * 0.23).toFixed(2) + "s");
          const lamp = document.createElement("i");
          lamp.className = "garland__lamp";
          const rgb = COLORS[idx % COLORS.length];
          lamp.style.setProperty("--rgb", rgb);
          el.appendChild(lamp);
          const b = { idx, el, lamp, x, wireY: wy, rgb, broken: false };
          if (broken.has(idx)) { b.broken = true; el.classList.add("is-broken"); }
          frag.appendChild(el);
          state.bulbs.push(b);
        }
      }
      box.appendChild(frag);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(CAT_H * dpr);
      canvas.style.width = W + "px";
      canvas.style.height = CAT_H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const s of shards) s.dead = true;
      flashes.length = 0;
    }

    const clampX = (x) => Math.max(14, Math.min(state.W - 14, x));
    // место отдыха кота: справа в поле за карточками, чтобы не лежать на тексте
    const homeX = () => (state.W >= 1100 ? state.W - 140 : state.W - 78);

    // --- лампочки ---
    function burst(x, y, rgb, count) {
      flashes.push({ x, y, rgb, t: 0 });
      for (let i = 0; i < count; i++) {
        const a = Math.random() * TAU, sp = 40 + Math.random() * 130;
        shards.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70,
          r: Math.random() * TAU, vr: (Math.random() - 0.5) * 14,
          s: 1.6 + Math.random() * 2.4,
          t: 0, life: 0.5 + Math.random() * 0.45,
          spark: i % 4 === 0, rgb
        });
      }
    }
    function popBulb(b, byUser) {
      if (b.broken) return;
      b.broken = true;
      broken.add(b.idx);
      b.el.classList.remove("is-new", "is-hot");
      b.el.classList.add("is-broken");
      const lampY = b.wireY + 13;
      burst(b.x, lampY, b.rgb, byUser ? 13 : 5);
      if (byUser) playPop((b.x / state.W) * 1.6 - 0.8);
      if (REDUCED) {
        // без анимации кота: лампочка чинится сама через пару секунд
        setTimeout(() => { if (b.broken) fixBulb(b, false); }, 1900);
      }
    }
    function fixBulb(b, withSound) {
      if (!b.broken) return;
      b.broken = false;
      broken.delete(b.idx);
      b.el.classList.remove("is-broken", "is-hot");
      b.el.classList.add("is-new");
      clearTimeout(b.timer);
      b.timer = setTimeout(() => b.el.classList.remove("is-new"), 950);
      burst(b.x, b.wireY + 13, b.rgb, 0);
      flashes.push({ x: b.x, y: b.wireY + 13, rgb: b.rgb, t: 0 });
      if (withSound) playChime((b.x / state.W) * 1.6 - 0.8);
    }

    // --- кот: геометрия прыжка ---
    function headPose(lookUp) {
      const q = Math.max(0, Math.min(1, lookUp));
      return { x: 16, y: -38 - 5.5 * q, rot: -0.3 * q };
    }
    function mouthLocal(lookUp) {
      const h = headPose(lookUp);
      return {
        x: h.x + MOUTH.x * Math.cos(h.rot) - MOUTH.y * Math.sin(h.rot),
        y: h.y + MOUTH.x * Math.sin(h.rot) + MOUTH.y * Math.cos(h.rot)
      };
    }
    function jumpPose(j, t) {
      if (t < CROUCH) {
        const c = t / CROUCH;
        return { dy: 0, squash: 0.55 * c, lookUp: 0.4 * c };
      }
      let u = t - CROUCH;
      if (u < AIR) {
        const s = u / AIR;
        return { dy: -j.h * 4 * s * (1 - s), squash: -0.3 + 0.75 * s, lookUp: 0.6 + 0.25 * Math.sin(Math.PI * s) };
      }
      u -= AIR;
      const e = Math.min(1, u / LAND);
      return { dy: 0, squash: 0.4 * Math.sin(Math.PI * e), lookUp: 0.3 * (1 - e) };
    }
    function startJump(b) {
      const toward = cat.fixDir || (b.x >= cat.x ? 1 : -1);
      cat.dir = toward;
      const mx = mouthLocal(0.85);
      const sx = 1 + 0.075 * 0.08, sy = 1 - 0.075 * 0.12;
      cat.x = clampX(b.x - toward * mx.x * sx * SCALE);
      cat.targetX = null; cat.then = null;
      cat.phase = 0;
      cat.carry = b.rgb;
      cat.look = 0; cat.lookTarget = 0;
      const needed = FEET_Y + mx.y * sy * SCALE - (b.wireY + 9);
      const h = Math.max(38, Math.min(64, needed));
      cat.jump = { t: 0, h, bulb: b, hung: false };
    }
    function maybeFix() {
      if (REDUCED || cat.jump || cat.fixBulb) return;
      if (cat.targetX != null) return;
      let best = null;
      for (const b of state.bulbs) {
        if (!b.broken) continue;
        if (!best || Math.abs(b.x - cat.x) < Math.abs(best.x - cat.x)) best = b;
      }
      if (!best) return;
      const off = mouthLocal(0.85).x * SCALE;
      // подходим с той стороны, откуда удобно прыгать и где хватает места до края экрана
      let dir = best.x >= cat.x ? 1 : -1;
      let stopX = best.x - dir * off;
      if (stopX < 14 || stopX > state.W - 14) {
        dir = -dir;
        stopX = best.x - dir * off;
      }
      stopX = clampX(stopX);
      cat.fixBulb = best;
      cat.fixDir = dir;
      if (Math.abs(stopX - cat.x) < 2.5) {
        cat.x = stopX;
        startJump(best);
      } else {
        cat.dir = stopX >= cat.x ? 1 : -1;
        cat.targetX = stopX;
        cat.speed = 240;
        cat.phase = 0;
        cat.then = () => startJump(best);
      }
    }
    function hop() {
      cat.jump = { t: 0, h: 15, bulb: null, hung: true };
      cat.phase = 0;
    }
    function idlePlan(now) {
      if (REDUCED || cat.jump || cat.fixBulb || cat.targetX != null) return;
      if (broken.size) return;
      if (now < cat.idleUntil) return;
      const r = Math.random();
      if (r < 0.3) {
        cat.lookTarget = 1; cat.lookUntil = now + 1300; cat.idleUntil = now + 2100;
      } else if (r < 0.55) {
        hop(); cat.idleUntil = now + 1300;
      } else if (r < 0.85) {
        const span = Math.min(260, state.W * 0.3);
        let nx = cat.x + (Math.random() * 2 - 1) * span;
        nx = Math.max(60, Math.min(state.W - 60, nx));
        if (Math.abs(nx - cat.x) < 40) nx = cat.x + (nx >= cat.x ? 70 : -70);
        cat.targetX = clampX(nx); cat.speed = 72; cat.phase = 0; cat.then = null;
        cat.idleUntil = now + 1800 + Math.random() * 2500;
      } else {
        // просто смотрит на гирлянду и ждёт
        cat.idleUntil = now + 900 + Math.random() * 900;
      }
    }
    function tick(now, dt) {
      cat.clock += dt;
      // плавный взгляд вверх
      if (now > cat.lookUntil) cat.lookTarget = 0;
      cat.look += (cat.lookTarget - cat.look) * Math.min(1, dt * 6);

      // ходьба
      if (cat.targetX != null) {
        const dx = cat.targetX - cat.x;
        const move = cat.speed * dt;
        cat.dir = dx < 0 ? -1 : 1;
        if (Math.abs(dx) <= move) {
          cat.x = cat.targetX;
          cat.targetX = null;
          cat.phase = 0;
          const cb = cat.then; cat.then = null;
          if (cb) cb();
        } else {
          cat.x += cat.dir * move;
          cat.phase += (move / 13) * Math.PI;
        }
      }

      // прыжок
      if (cat.jump) {
        const j = cat.jump;
        j.t += dt;
        if (j.bulb && !j.hung && j.t >= CROUCH && j.t < CROUCH + AIR) {
          const jp = jumpPose(j, j.t);
          const q = Math.max(0, Math.min(1, jp.lookUp));
          const mp = mouthLocal(q);
          const mx = cat.x + cat.dir * mp.x * (1 + jp.squash * 0.08) * SCALE;
          const my = FEET_Y + jp.dy + mp.y * (1 - jp.squash * 0.12) * SCALE;
          if (my <= j.bulb.wireY + 11 && Math.abs(mx - j.bulb.x) < 20) {
            j.hung = true;
            cat.carry = null;
            fixBulb(j.bulb, true);
          }
        }
        if (j.t >= CROUCH + AIR + LAND) {
          const b = j.bulb;
          cat.jump = null;
          if (b) {
            // если вдруг не успел повесить в воздухе — вешаем сейчас
            if (!j.hung) { cat.carry = null; fixBulb(b, true); }
            cat.fixBulb = null;
            cat.idleUntil = now + 700 + Math.random() * 900;
          }
        }
      }

      // иногда лампочка перегорает сама (не чаще двух одновременно)
      if (now >= nextBurn && !REDUCED) {
        nextBurn = now + 9000 + Math.random() * 8000;
        if (broken.size < 2) {
          const lit = state.bulbs.filter((b) => !b.broken && b !== cat.fixBulb);
          if (lit.length > 4) popBulb(lit[Math.floor(Math.random() * lit.length)], false);
        }
      }
      maybeFix();
      idlePlan(now);

      // частицы
      for (let i = flashes.length - 1; i >= 0; i--) {
        flashes[i].t += dt;
        if (flashes[i].t > 0.2) flashes.splice(i, 1);
      }
      for (let i = shards.length - 1; i >= 0; i--) {
        const s = shards[i];
        s.t += dt;
        if (s.t >= s.life || s.dead) { shards.splice(i, 1); continue; }
        s.vy += 560 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.vr * dt;
      }
    }

    // --- рисование кота (чёрный чиби-кот в шапке Деда Мороза и светящихся наушниках) ---
    const INK = "#07080d", FUR = "#232839", FUR_HI = "#3d4663", FUR_LO = "#141826";
    const RIM = "120,232,255", EYE = "#86f7ff";
    const HAT = "#e5374f", HAT_HI = "#ff6b7f", HAT_LO = "#8e1b33";
    const SNOW = "#f4f9ff", SNOW_LO = "#bcd6ee";

    function ell(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); }
    function ball(c, x, y, r, top, bottom) {
      if (bottom) { c.fillStyle = bottom; c.beginPath(); c.arc(x, y + 0.5, r, 0, TAU); c.fill(); }
      c.fillStyle = top; c.beginPath(); c.arc(x, y, r * 0.9, 0, TAU); c.fill();
    }
    function leg(c, hx, hy, ang, color, paw) {
      const len = 13;
      const x = hx + Math.sin(ang) * len, y = hy + Math.cos(ang) * len;
      c.lineCap = "round";
      c.strokeStyle = INK; c.lineWidth = 6.8;
      c.beginPath(); c.moveTo(hx + 0.8, hy); c.lineTo(x + 0.8, y); c.stroke();
      c.strokeStyle = color; c.lineWidth = 4.4;
      c.beginPath(); c.moveTo(hx + 0.8, hy); c.lineTo(x + 0.8, y); c.stroke();
      c.fillStyle = paw; c.beginPath(); c.ellipse(x + 1.4, y + 0.6, 3.4, 2.6, 0, 0, TAU); c.fill();
    }
    function bodyPath(c) {
      c.beginPath();
      c.moveTo(-23, -21);
      c.bezierCurveTo(-23, -32, -8, -35, 6, -33);
      c.bezierCurveTo(15, -31, 19, -23, 16, -15);
      c.bezierCurveTo(11, -9, -18, -9, -22, -13);
      c.bezierCurveTo(-24, -15, -24, -18, -23, -21);
      c.closePath();
    }
    function hatPath(c, px, py) {
      c.beginPath();
      c.moveTo(11, -11);
      c.bezierCurveTo(8, -25, 1, -37, -10, -37);
      c.bezierCurveTo(-17, -37, -23, -33, px, py);
      c.bezierCurveTo(px + 6, py + 4, -15, -10, -11, -8);
      c.closePath();
    }
    function handBulb(c, x, y, rgb) {
      c.save();
      c.shadowColor = "rgba(" + rgb + ",.9)"; c.shadowBlur = 9;
      c.fillStyle = "rgba(" + rgb + ",.95)";
      ell(c, x, y + 7.5, 4.7, 5.5); c.fill();
      c.restore();
      c.fillStyle = "rgba(255,255,255,.82)";
      c.beginPath(); c.arc(x - 1.5, y + 5.6, 1.2, 0, TAU); c.fill();
      c.fillStyle = "#4a5466";
      c.fillRect(x - 2.5, y - 0.5, 5, 3.6);
    }
    function drawCat(c, p) {
      const walking = p.phase !== null;
      const ph = p.phase || 0;
      const bob = p.bob || 0;
      const lookUp = Math.max(0, Math.min(1, p.lookUp || 0));
      const clk = p.clock || 0;

      // хвост
      const tw = Math.sin(clk * 2.4) * 3 + lookUp * -3;
      c.lineCap = "round"; c.lineJoin = "round";
      c.strokeStyle = INK; c.lineWidth = 7.2;
      c.beginPath(); c.moveTo(-22, -21 + bob);
      c.bezierCurveTo(-33, -24 + bob, -38, -35 + bob, -35 + tw, -47 + bob); c.stroke();
      c.strokeStyle = FUR_HI; c.lineWidth = 4.5;
      c.beginPath(); c.moveTo(-22, -21 + bob);
      c.bezierCurveTo(-33, -24 + bob, -38, -35 + bob, -35 + tw, -47 + bob); c.stroke();
      c.fillStyle = INK; c.beginPath(); c.arc(-35 + tw, -47 + bob, 4.4, 0, TAU); c.fill();
      c.fillStyle = SNOW; c.beginPath(); c.arc(-35 + tw, -47.2 + bob, 3.1, 0, TAU); c.fill();

      // дальние лапы
      const swing = walking ? Math.sin(ph) * 0.62 : 0;
      leg(c, -13, -14 + bob, swing, "#10131f", "#181c2b");
      leg(c, 6, -14 + bob, -swing, "#10131f", "#181c2b");

      // туловище
      c.save(); c.translate(0, bob);
      c.save(); c.shadowColor = "rgba(" + RIM + ",.8)"; c.shadowBlur = 7;
      c.fillStyle = INK; bodyPath(c); c.fill(); c.restore();
      const bg = c.createLinearGradient(0, -35, 0, -9);
      bg.addColorStop(0, FUR_HI); bg.addColorStop(0.45, FUR); bg.addColorStop(1, FUR_LO);
      c.fillStyle = bg; c.strokeStyle = INK; c.lineWidth = 1.6;
      bodyPath(c); c.fill(); c.stroke();
      c.strokeStyle = "rgba(" + RIM + ",.72)"; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(-21, -23); c.bezierCurveTo(-20, -32, -6, -34.5, 6, -32.5); c.stroke();
      // снег на спине
      ball(c, -9, -33.2, 3.5, SNOW, SNOW_LO);
      ball(c, -4, -34.6, 3.8, SNOW, SNOW_LO);
      ball(c, 1, -33.8, 3.3, SNOW, SNOW_LO);
      c.restore();

      // ближние лапы
      leg(c, -15, -14 + bob, -swing, FUR, FUR_HI);
      leg(c, 8, -14 + bob, swing, FUR, FUR_HI);

      // голова
      const hp = headPose(lookUp);
      const hx = hp.x, hy = hp.y + bob, rot = hp.rot;
      c.save();
      c.translate(hx, hy); c.rotate(rot);

      c.save(); c.shadowColor = "rgba(" + RIM + ",.85)"; c.shadowBlur = 8;
      c.fillStyle = INK; ell(c, 0, 0, 15.5, 13); c.fill(); c.restore();
      const hg = c.createRadialGradient(-3, -5, 1, 0, 0, 15);
      hg.addColorStop(0, FUR_HI); hg.addColorStop(0.6, FUR); hg.addColorStop(1, FUR_LO);
      c.fillStyle = hg; c.strokeStyle = INK; c.lineWidth = 1.6;
      ell(c, 0, 0, 15.5, 13); c.fill(); c.stroke();
      c.strokeStyle = "rgba(" + RIM + ",.7)"; c.lineWidth = 1.1;
      c.beginPath(); c.ellipse(0, 0, 14.5, 12, 0, 3.35, 4.55); c.stroke();

      // счастливые закрытые глаза
      c.save(); c.shadowColor = EYE; c.shadowBlur = 6;
      c.strokeStyle = EYE; c.lineWidth = 2.1; c.lineCap = "round";
      c.beginPath(); c.moveTo(2.5, -0.5); c.quadraticCurveTo(5, -4.6, 7.8, -0.8); c.stroke();
      c.beginPath(); c.moveTo(10.2, -0.9); c.quadraticCurveTo(12.4, -4.2, 14.2, -1.2); c.stroke();
      c.restore();
      // носик, улыбка, усы
      c.fillStyle = "#0a0b12"; ell(c, 12.8, 2.5, 1.35, 0.95); c.fill();
      c.strokeStyle = "#0a0b12"; c.lineWidth = 0.9;
      c.beginPath(); c.moveTo(12.8, 3.3); c.quadraticCurveTo(12, 5.6, 9.8, 5); c.stroke();
      c.strokeStyle = "rgba(215,230,255,.55)"; c.lineWidth = 0.6;
      c.beginPath();
      c.moveTo(13.2, 4); c.lineTo(19.8, 3); c.moveTo(13.2, 5); c.lineTo(19.4, 6);
      c.moveTo(5, 4.8); c.lineTo(-1, 5.6); c.stroke();

      // наушники: дужка и светящаяся чашка
      c.strokeStyle = INK; c.lineWidth = 3.4;
      c.beginPath(); c.ellipse(-1, -1, 14.5, 13.5, 0, 3.72, 5.02); c.stroke();
      c.strokeStyle = "#2b3454"; c.lineWidth = 1.9;
      c.beginPath(); c.ellipse(-1, -1, 14.5, 13.5, 0, 3.72, 5.02); c.stroke();
      c.fillStyle = INK; ell(c, -9, 3.2, 5.2, 6); c.fill();
      c.fillStyle = "#1a2038"; ell(c, -9, 3.2, 4.1, 4.9); c.fill();
      c.save(); c.shadowColor = EYE; c.shadowBlur = 5;
      c.strokeStyle = EYE; c.lineWidth = 1.2; ell(c, -9, 3.2, 3, 3.8); c.stroke(); c.restore();
      c.fillStyle = EYE;
      c.beginPath();
      c.moveTo(-10.4, 0); c.lineTo(-8.4, 0); c.lineTo(-9.4, 2.4); c.lineTo(-7.6, 2.4); c.lineTo(-10.6, 6.2);
      c.lineTo(-9.7, 3.3); c.lineTo(-11.4, 3.3); c.closePath(); c.fill();

      // ухо (выглядывает из-под шапки)
      c.fillStyle = INK; c.beginPath(); c.moveTo(6, -9); c.lineTo(18, -21.5); c.lineTo(18.2, -3.5); c.closePath(); c.fill();
      c.fillStyle = FUR; c.beginPath(); c.moveTo(8, -9.4); c.lineTo(17.2, -19); c.lineTo(17, -5.5); c.closePath(); c.fill();
      c.fillStyle = "rgba(" + RIM + ",.65)"; c.beginPath(); c.moveTo(17, -18.5); c.lineTo(17, -6.5); c.lineTo(16, -7); c.closePath(); c.fill();

      // шапка Деда Мороза
      const sw = Math.sin(clk * 2.3 + 0.5) * 2.4;
      const px = -26 + sw * 0.5, py = -14 + sw;
      c.save(); c.shadowColor = "rgba(255,70,100,.55)"; c.shadowBlur = 7;
      c.fillStyle = INK; hatPath(c, px, py); c.fill(); c.restore();
      const hatG = c.createLinearGradient(-16, -28, 9, -9);
      hatG.addColorStop(0, HAT_LO); hatG.addColorStop(0.5, HAT); hatG.addColorStop(1, HAT_HI);
      c.fillStyle = hatG; c.strokeStyle = INK; c.lineWidth = 1.4;
      hatPath(c, px, py); c.fill(); c.stroke();
      c.strokeStyle = "rgba(255,150,170,.55)"; c.lineWidth = 1;
      c.beginPath(); c.moveTo(6, -20); c.bezierCurveTo(4, -28, -3, -34, -9, -35); c.stroke();
      // помпон
      ball(c, px, py, 4.8, SNOW, SNOW_LO);
      // меховая опушка
      const brim = [[-11, -9.5, 3.2], [-7.5, -11.2, 3.4], [-3.5, -12.4, 3.6], [0.8, -13, 3.8], [5, -12.9, 3.6], [9, -12.2, 3.4], [11.8, -10.4, 3]];
      for (const f of brim) { c.fillStyle = SNOW_LO; c.beginPath(); c.arc(f[0], f[1] + 0.6, f[2], 0, TAU); c.fill(); }
      for (const f of brim) { c.fillStyle = SNOW; c.beginPath(); c.arc(f[0], f[1], f[2] * 0.9, 0, TAU); c.fill(); }

      c.restore(); // голова

      // лампочка в зубах
      if (p.bulb) {
        const mp = mouthLocal(lookUp);
        handBulb(c, hp.x + mp.x - 0.5, hy + mp.y + 1.5, p.bulb);
      }
    }

    function render() {
      const W = state.W;
      ctx.clearRect(0, 0, W, CAT_H);
      const jp = cat.jump ? jumpPose(cat.jump, cat.jump.t) : { dy: 0, squash: 0, lookUp: 0 };
      const lift = Math.max(0, -jp.dy);
      ctx.fillStyle = "rgba(0,0,0," + Math.max(0.1, 0.36 - lift * 0.004).toFixed(3) + ")";
      ctx.beginPath(); ctx.ellipse(cat.x, FEET_Y + 2, Math.max(8, 27 - lift * 0.22), 3.6, 0, 0, TAU); ctx.fill();

      if (cat.x > -70 && cat.x < W + 70) {
        ctx.save();
        ctx.translate(cat.x, FEET_Y + jp.dy);
        ctx.scale(cat.dir * SCALE, SCALE);
        ctx.scale(1 + jp.squash * 0.08, 1 - jp.squash * 0.12);
        const walking = cat.targetX != null;
        drawCat(ctx, {
          phase: walking ? cat.phase : null,
          bob: walking ? -Math.abs(Math.sin(cat.phase)) * 1.3 : Math.sin(cat.clock * 2.1) * 0.55,
          lookUp: Math.max(0, Math.min(1, jp.lookUp + (cat.jump ? 0 : cat.look))),
          clock: cat.clock,
          bulb: cat.carry
        });
        ctx.restore();
      }

      // вспышки
      for (const f of flashes) {
        const k = Math.min(1, f.t / 0.2);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(" + f.rgb + "," + (0.6 * (1 - k)).toFixed(3) + ")";
        ctx.beginPath(); ctx.arc(f.x, f.y, 6 + 24 * k, 0, TAU); ctx.fill();
        ctx.restore();
      }
      // осколки стекла
      for (const s of shards) {
        const a = Math.max(0, 1 - s.t / s.life);
        ctx.save();
        ctx.translate(s.x, s.y); ctx.rotate(s.r); ctx.globalAlpha = a;
        if (s.spark) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(-1.4, -0.5, 2.8, 1); ctx.fillRect(-0.5, -1.4, 1, 2.8);
        } else {
          ctx.fillStyle = "rgba(" + s.rgb + ",.95)";
          ctx.beginPath(); ctx.moveTo(-s.s, -s.s * 0.6); ctx.lineTo(s.s, -s.s * 0.2); ctx.lineTo(-s.s * 0.2, s.s); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.moveTo(-s.s, -s.s * 0.6); ctx.lineTo(s.s, -s.s * 0.2); ctx.stroke();
        }
        ctx.restore();
      }
    }

    // --- события ---
    const onPick = (e) => {
      const el = e.target && e.target.closest ? e.target.closest(".garland__bulb") : null;
      if (!el || (e.pointerType === "mouse" && e.button !== 0)) return;
      const b = state.bulbs.find((v) => v.el === el);
      if (!b || b.broken) return;
      e.preventDefault();
      popBulb(b, true);
    };
    box.addEventListener("pointerdown", onPick);

    // --- пасхалка: 3 клика по коту-электрику = скример ---
    let catClickCount = 0;
    let catClickTimer = 0;
    let screamerOverlay = null;
    let screamerVideo = null;
    let screamerAudioCtx = null;
    let screamerGainNode = null;
    let screamerSource = null;

    // хитбокс кота на канвасе (в координатах канваса)
    const getCatHitbox = () => {
      const scale = SCALE * 0.95;
      const catW = 52 * scale; // ширина кота ~52px
      const catH = 70 * scale; // высота кота ~70px
      const centerX = cat.x;
      const centerY = FEET_Y - catH / 2;
      return {
        x1: centerX - catW / 2,
        x2: centerX + catW / 2,
        y1: centerY - catH / 2,
        y2: centerY + catH / 2
      };
    };

    // проверка попадания в хитбокс кота (в экранных координатах)
    const isClickOnCat = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const hb = getCatHitbox();
      return x >= hb.x1 && x <= hb.x2 && y >= hb.y1 && y <= hb.y2;
    };

    // создание оверлея скримера
    const createScreamerOverlay = () => {
      if (screamerOverlay) return screamerOverlay;

      screamerOverlay = document.createElement("div");
      screamerOverlay.className = "screamer-overlay";
      screamerOverlay.style.cssText = `
        position: fixed; inset: 0; z-index: 99999;
        background: #000;
        display: flex; align-items: center; justify-content: center;
        opacity: 0; pointer-events: none;
        transition: opacity 0.08s ease-out;
      `;

      screamerVideo = document.createElement("video");
      screamerVideo.src = "assets/cat-screamer.mp4";
      screamerVideo.style.cssText = `
        width: 100vw; height: 100vh; object-fit: cover;
        transform: scale(0.6);
        transition: transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1);
      `;
      screamerVideo.muted = false;
      screamerVideo.volume = 1.0;
      screamerVideo.playsInline = true;

      screamerOverlay.appendChild(screamerVideo);
      document.body.appendChild(screamerOverlay);

      return screamerOverlay;
    };

    // Web Audio API: 4x gain
    const setupScreamerAudio = () => {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;

        // переиспользуем AudioContext
        if (!screamerAudioCtx) {
          screamerAudioCtx = new AC();
        }
        if (screamerAudioCtx.state === "suspended") {
          screamerAudioCtx.resume();
        }

        // создаём новый GainNode каждый раз (старый source отключаем)
        if (screamerSource) {
          try { screamerSource.disconnect(); } catch {}
          screamerSource = null;
        }
        if (screamerGainNode) {
          try { screamerGainNode.disconnect(); } catch {}
          screamerGainNode = null;
        }

        screamerGainNode = screamerAudioCtx.createGain();
        screamerGainNode.gain.value = 4.0; // 400% громкости
        screamerGainNode.connect(screamerAudioCtx.destination);

        screamerSource = screamerAudioCtx.createMediaElementSource(screamerVideo);
        screamerSource.connect(screamerGainNode);

        return screamerGainNode;
      } catch (e) {
        console.warn("[screamer] Web Audio API недоступен:", e);
        return null;
      }
    };

    // показать скример
    const showScreamer = () => {
      const overlay = createScreamerOverlay();
      setupScreamerAudio();

      // форс-рефлов для анимации
      overlay.offsetHeight;
      overlay.style.opacity = "1";
      overlay.style.pointerEvents = "auto";

      // тряска экрана + scale-in видео
      requestAnimationFrame(() => {
        screamerVideo.style.transform = "scale(1)";
        // тряска через CSS animation
        overlay.style.animation = "screamerShake 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)";
      });

      // автовоспроизведение
      const playPromise = screamerVideo.play();
      if (playPromise) {
        playPromise.catch(() => {
          // если браузер заблокировал автовоспроизведение - пробуем при следующем взаимодействии
          const resume = () => {
            screamerVideo.play().catch(() => {});
            document.removeEventListener("pointerdown", resume);
            document.removeEventListener("keydown", resume);
          };
          document.addEventListener("pointerdown", resume, { once: true });
          document.addEventListener("keydown", resume, { once: true });
        });
      }

      // автоскрытие по окончании видео
      screamerVideo.onended = hideScreamer;
    };

    // скрыть скример
    const hideScreamer = () => {
      if (!screamerOverlay) return;

      // убираем анимацию тряски
      screamerOverlay.style.animation = "";
      screamerOverlay.style.opacity = "0";
      screamerOverlay.style.pointerEvents = "none";

      // останавливаем и сбрасываем видео
      if (screamerVideo) {
        screamerVideo.pause();
        screamerVideo.currentTime = 0;
        screamerVideo.style.transform = "scale(0.6)";
        screamerVideo.onended = null;
      }

      // чистим AudioContext source (но оставляем ctx и gain для переиспользования)
      if (screamerSource) {
        try { screamerSource.disconnect(); } catch {}
        screamerSource = null;
      }

      // убираем оверлей из DOM через таймаут (после fade-out)
      setTimeout(() => {
        if (screamerOverlay && screamerOverlay.parentNode) {
          screamerOverlay.parentNode.removeChild(screamerOverlay);
        }
        screamerOverlay = null;
        screamerVideo = null;
      }, 150);

      // сброс счётчика кликов
      catClickCount = 0;
    };

    // обработчик кликов по документу для проверки попадания в кота (capture phase)
    const onDocumentClick = (e) => {
      // только левый клик мыши / тач
      if (e.pointerType === "mouse" && e.button !== 0) return;

      if (isClickOnCat(e.clientX, e.clientY)) {
        const now = performance.now();
        if (now - catClickTimer > 1500) {
          catClickCount = 1;
        } else {
          catClickCount++;
        }
        catClickTimer = now;

        if (catClickCount >= 3) {
          catClickCount = 0;
          showScreamer();
        }
      } else {
        // клик мимо кота — сброс, если прошло много времени
        const now = performance.now();
        if (now - catClickTimer > 1500) catClickCount = 0;
      }
    };
    document.addEventListener("click", onDocumentClick, { capture: true });

    // лампочки разгораются рядом с курсором
    let hot = [];
    const onMove = (e) => {
      const next = [];
      if (e.pointerType !== "touch" && e.clientY <= 175) {
        for (const b of state.bulbs) {
          if (!b.broken && Math.abs(b.x - e.clientX) < 74) next.push(b.el);
        }
      }
      for (const el of hot) if (!next.includes(el)) el.classList.remove("is-hot");
      for (const el of next) el.classList.add("is-hot");
      hot = next;
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => {
      for (const el of hot) el.classList.remove("is-hot");
      hot = [];
    });

    // --- запуск ---
    layout();
    cat.x = clampX(homeX());
    cat.dir = 1;
    if (REDUCED || TOUCH) {
      // без анимации: статичный кот и неподвижные лампочки
      cat.clock = 0;
      render();
      window.addEventListener("resize", () => {
        layout();
        cat.x = clampX(homeX());
        render();
      });
      return;
    }

    // первый заход: кот прибегает слева и остаётся под гирляндой
    cat.x = -46;
    cat.targetX = clampX(homeX());
    cat.speed = 210;
    cat.phase = 0;
    nextBurn = performance.now() + 5200 + Math.random() * 3000;
    cat.idleUntil = 0;

    // Use AnimationManager for controlled 30 FPS loop
    let lastTime = performance.now();
    AnimationManager.add('garland', (dt, now) => {
      tick(now, dt);
      render();
    }, 30);

    // Resize handler with debounce
    let resizeTimeout = 0;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        layout();
        cat.fixBulb = null; cat.jump = null; cat.carry = null; cat.then = null;
        cat.targetX = null; cat.idleUntil = 0;
        cat.x = clampX(cat.x);
      }, 100);
    });
  }

  /* ---------- зима: падающий снег ---------- */
  function initSnow() {
    if (TOUCH) return; // на мобильных снег отключён ради плавности
    const canvas = document.createElement("canvas");
    canvas.className = "snow";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0, h = 0, dpr = 1;
    const flakes = [];
    // Уменьшено в 2 раза: было 68 → 34 снежинки
    const COUNT = 34;

    const makeFlake = (anywhere) => {
      const r = 0.9 + Math.random() * 2.1;
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -10,
        r,
        vy: 0.35 + r * 0.28 + Math.random() * 0.4,
        vx: (Math.random() - 0.5) * 0.35,
        phase: Math.random() * Math.PI * 2,
        amp: 0.3 + Math.random() * 0.8,
        a: 0.32 + Math.random() * 0.5
      };
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${f.a})`;
        ctx.fill();
      }
    };

    function resize() {
      dpr = getDPR();
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!flakes.length) {
        for (let i = 0; i < COUNT; i++) flakes.push(makeFlake(true));
      }
    }

    resize();
    window.addEventListener("resize", resize);

    if (REDUCED) {
      draw();
      window.addEventListener("resize", draw);
      return;
    }

    // Снегопад: 24 FPS (визуально плавно, CPU в 2-3 раза меньше)
    AnimationManager.add('snow', (dt, now) => {
      const t = now / 1000;
      for (const f of flakes) {
        f.y += f.vy * dt * 60;
        f.x += (f.vx + Math.sin(t * 0.8 + f.phase) * f.amp * 0.35) * dt * 60;
        if (f.y > h + 8) {
          const n = makeFlake(false);
          Object.assign(f, n, { y: -8, x: Math.random() * w });
        }
        if (f.x < -8) f.x = w + 8;
        else if (f.x > w + 8) f.x = -8;
      }
      draw();
    }, 24);
  }

  /* ---------- фоновые эффекты: ?bg=aurora | depth | season | photo | none ---------- */
  function detectBg() {
    const allowed = ["aurora", "depth", "season", "photo", "none"];
    const params = new URLSearchParams(location.search);
    const qp = String(params.get("bg") || "").toLowerCase();
    const qphoto = String(params.get("photo") || "").trim();
    // ?photo=<имя> без ?bg=... сразу включает фото-фон (удобно для предпросмотра)
    if (!qp && /^[a-z0-9_-]+$/i.test(qphoto)) return "photo";
    if (allowed.includes(qp)) return qp;
    const fromCfg = String(cfg.background || "none").toLowerCase();
    return allowed.includes(fromCfg) ? fromCfg : "none";
  }

  // путь к фото: ?photo=<имя из assets/bg/> или backgroundPhoto из конфига
  function detectPhoto() {
    const qp = String(new URLSearchParams(location.search).get("photo") || "").trim();
    if (/^[a-z0-9_-]+$/i.test(qp)) return `assets/bg/${qp}.webp`;
    return String(cfg.backgroundPhoto || "").trim();
  }

  function initPhoto(path) {
    const root = document.documentElement;
    const el = document.querySelector(".bg-photo");
    if (!path || !el) return false;
    el.style.backgroundImage = `url("${path.replace(/"/g, "%22")}")`;
    const img = new Image();
    img.onload = () => { root.dataset.photoReady = "1"; };
    img.onerror = () => {
      console.warn("[bg-photo] не загрузился:", path);
      root.dataset.photoReady = "1";
    };
    img.src = path;
    if (img.complete && img.naturalWidth) root.dataset.photoReady = "1";
    return true;
  }

  function initBackgroundFx(bg, season) {
    if (bg === "none") return;
    const TAU = Math.PI * 2;
    const rand = (a, b) => a + Math.random() * (b - a);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const root = document.documentElement;
    const glowEl = document.querySelector(".cursor-glow");
    const canvas = document.querySelector(".bg-canvas");
    const ctx = canvas && canvas.getContext("2d");
    const isPhoto = bg === "photo";
    const wantCursor = !TOUCH && (bg === "depth" || bg === "season" || isPhoto);
    const withStars = bg === "aurora" || bg === "depth" || isPhoto;
    const withDust = bg === "depth";
    // зимой вместо дождя и так идёт снег — дождь в фото-режиме не показываем
    const withRain = isPhoto && season !== "winter";
    const withSeason = bg === "season" && season !== "winter";
    const st = { tx: 0.5, ty: 0.36, x: 0.5, y: 0.36, tpx: 0, tpy: 0, px: 0, py: 0 };

    if (wantCursor && !REDUCED) {
      if (glowEl) glowEl.style.transform = `translate3d(${(window.innerWidth * 0.5).toFixed(1)}px, ${(window.innerHeight * 0.36).toFixed(1)}px, 0)`;
      window.addEventListener("pointermove", (e) => {
        st.tx = e.clientX / Math.max(1, window.innerWidth);
        st.ty = e.clientY / Math.max(1, window.innerHeight);
        st.tpx = st.tx * 2 - 1;
        st.tpy = st.ty * 2 - 1;
      }, { passive: true });
    } else if (glowEl) {
      glowEl.style.display = "none";
    }

    if (!ctx) return;
    let W = 0, H = 0, dpr = 1;
    const stars = [], dust = [], parts = [], rain = [];

    const PETAL_COLORS = ["#ffd1e6", "#ffb7d5", "#ffe4f0", "#f9a8d4", "#fbcfe8"];
    const LEAF_COLORS = ["#fb923c", "#f97316", "#f43f5e", "#facc15", "#ea580c", "#fdba74"];
    const FLY_COLORS = ["255,236,120", "200,255,140", "255,220,140", "180,245,255"];

    // Для aurora/depth: stars статичны (рисуем 1 раз), остальные эффекты анимированы
    const staticStars = bg === "aurora" || bg === "depth";
    let starsDrawn = false;

    function resize() {
      dpr = getDPR();
      W = Math.max(1, window.innerWidth);
      H = Math.max(1, window.innerHeight);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (!stars.length && withStars) {
        // Уменьшено в 2 раза: base было 60-150
        const base = Math.round(Math.max(30, Math.min(75, (W * H) / 32000))) + (bg === "depth" ? 10 : 0);
        const n = isPhoto ? Math.max(12, Math.round(base * 0.38)) : base;
        for (let i = 0; i < n; i++) {
          stars.push({
            x: Math.random(), y: Math.random(), r: rand(0.5, 1.6), a: rand(0.2, 0.7),
            sp: rand(0.5, 2.2), ph: rand(0, TAU), depth: rand(0.3, 1),
            tint: Math.random() < 0.25 ? pick(["200,220,255", "190,250,255", "230,210,255"]) : "255,255,255"
          });
        }
      }
      if (!rain.length && withRain) {
        // Уменьшено в 2 раза: было 54-130
        const rn = Math.round(Math.max(27, Math.min(65, (W * H) / 28000)));
        for (let i = 0; i < rn; i++) {
          rain.push({
            x: Math.random() * W, y: Math.random() * H, len: rand(9, 24),
            vy: rand(560, 960), slant: rand(0.14, 0.28), a: rand(0.06, 0.2), w: rand(0.7, 1.3), ph: rand(0, TAU)
          });
        }
      }
      if (!dust.length && withDust) {
        // Уменьшено в 2 раза: было 38
        for (let i = 0; i < 19; i++) {
          dust.push({
            x: Math.random() * W, y: Math.random() * H, r: rand(0.7, 2.2),
            vx: rand(-7, 7), vy: rand(-15, -4), ph: rand(0, TAU), sp: rand(0.5, 1.4), a: rand(0.18, 0.5),
            tint: Math.random() < 0.4 ? "160,235,255" : "255,255,255"
          });
        }
      }
      if (!parts.length && withSeason) {
        if (season === "spring") {
          // Уменьшено в 2 раза: было 34
          for (let i = 0; i < 17; i++) {
            parts.push({
              x: rand(-40, W + 40), y: rand(0, H), r: rand(3.6, 7.2),
              vy: rand(22, 46), vx: rand(-10, 14), rot: rand(0, TAU), vr: rand(-1.6, 1.6),
              sway: rand(16, 44), sp: rand(0.5, 1.1), ph: rand(0, TAU), color: pick(PETAL_COLORS), a: rand(0.55, 0.9)
            });
          }
        } else if (season === "summer") {
          // Уменьшено в 2 раза: было 26
          for (let i = 0; i < 13; i++) {
            parts.push({
              bx: rand(20, W - 20), by: rand(20, H - 20), ax: rand(26, 62), ay: rand(18, 46),
              sx: rand(0.16, 0.4), sy: rand(0.2, 0.46), ph: rand(0, TAU), r: rand(1.2, 2.4),
              pulse: rand(0.7, 1.9), rgb: pick(FLY_COLORS), wx: rand(0.05, 0.1), wy: rand(0.04, 0.09)
            });
          }
        } else {
          // Уменьшено в 2 раза: было 24
          for (let i = 0; i < 12; i++) {
            parts.push({
              x: rand(-40, W + 40), y: rand(0, H), r: rand(4.6, 8.4),
              vy: rand(26, 52), vx: rand(-16, 18), rot: rand(0, TAU), vr: rand(-1.4, 1.4),
              sway: rand(22, 52), sp: rand(0.6, 1.2), ph: rand(0, TAU), color: pick(LEAF_COLORS), a: rand(0.6, 0.9)
            });
          }
        }
      }
      starsDrawn = false; // перерисуем звёзды при ресайзе
    }

    // Рисование звёзд: для staticStars (aurora/depth) — без мерцания, 1 раз
    function drawStars(t) {
      for (const s of stars) {
        const tw = staticStars ? 1 : (0.55 + 0.45 * Math.sin(t * s.sp + s.ph));
        const x = s.x * W + st.px * 16 * s.depth;
        const y = s.y * H + st.py * 11 * s.depth;
        const a = s.a * tw;
        ctx.fillStyle = "rgb(" + s.tint + ")";
        if (s.r > 1.35) {
          ctx.globalAlpha = a * 0.22;
          ctx.beginPath(); ctx.arc(x, y, s.r * 3.2, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    function drawDust(t, dt) {
      for (const d of dust) {
        d.x += (d.vx + Math.sin(t * d.sp + d.ph) * 6) * dt;
        d.y += d.vy * dt;
        if (d.y < -12) { d.y = H + 10; d.x = Math.random() * W; }
        if (d.x < -12) d.x = W + 10; else if (d.x > W + 12) d.x = -12;
        const a = d.a * (0.55 + 0.45 * Math.sin(t * d.sp * 1.6 + d.ph));
        ctx.globalAlpha = Math.max(0, a);
        ctx.fillStyle = "rgb(" + d.tint + ")";
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    function drawRain(t, dt) {
      ctx.lineCap = "round";
      ctx.strokeStyle = "#dfe8ff";
      for (const d of rain) {
        d.y += d.vy * dt;
        d.x += d.vy * d.slant * dt;
        if (d.y - d.len > H + 10) {
          d.y = -20 - Math.random() * 80;
          d.x = Math.random() * (W + 200) - 100;
        }
        if (d.x > W + 30) d.x = -30;
        const f = 0.75 + 0.25 * Math.sin(t * 2.2 + d.ph);
        ctx.globalAlpha = d.a * f;
        ctx.lineWidth = d.w;
        ctx.beginPath();
        ctx.moveTo(d.x - d.len * d.slant, d.y - d.len);
        ctx.lineTo(d.x, d.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function drawPetals(t, dt) {
      for (const p of parts) {
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(t * p.sp + p.ph) * p.sway * 0.7) * dt;
        p.rot += p.vr * dt;
        if (p.y > H + 20) { p.y = -20; p.x = rand(-40, W + 40); }
        if (p.x < -50) p.x = W + 40; else if (p.x > W + 50) p.x = -40;
        const r = p.r;
        const fold = 0.55 + 0.45 * Math.abs(Math.cos(t * p.sp * 1.7 + p.ph));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(fold, 1);
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, "#fff2f8"); g.addColorStop(0.55, p.color); g.addColorStop(1, p.color);
        ctx.globalAlpha = p.a;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.bezierCurveTo(r * 1.05, -r * 0.45, r * 0.82, r * 0.72, 0, r);
        ctx.bezierCurveTo(-r * 0.82, r * 0.72, -r * 1.05, -r * 0.45, 0, -r);
        ctx.fill();
        ctx.globalAlpha = p.a * 0.45;
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(0.6, r * 0.12);
        ctx.beginPath(); ctx.moveTo(0, -r * 0.7); ctx.quadraticCurveTo(r * 0.18, 0, 0, r * 0.75); ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    function drawLeaves(t, dt) {
      for (const p of parts) {
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(t * p.sp + p.ph) * p.sway * 0.8) * dt;
        p.rot += p.vr * dt;
        if (p.y > H + 24) { p.y = -24; p.x = rand(-40, W + 40); }
        if (p.x < -60) p.x = W + 50; else if (p.x > W + 60) p.x = -50;
        const r = p.r;
        const tumble = 0.35 + 0.65 * Math.abs(Math.cos(t * p.sp * 1.5 + p.ph));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot + Math.sin(t * p.sp + p.ph) * 0.5);
        ctx.scale(tumble, 1);
        ctx.globalAlpha = p.a;
        const g = ctx.createLinearGradient(-r, -r * 0.6, r, r * 0.6);
        g.addColorStop(0, p.color); g.addColorStop(1, "#8a2c0d");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.bezierCurveTo(-r * 0.45, -r * 0.78, r * 0.55, -r * 0.72, r, 0);
        ctx.bezierCurveTo(r * 0.55, r * 0.72, -r * 0.45, r * 0.78, -r, 0);
        ctx.fill();
        ctx.strokeStyle = "rgba(40,16,4,0.45)"; ctx.lineWidth = Math.max(0.6, r * 0.13);
        ctx.beginPath(); ctx.moveTo(-r * 1.15, 0); ctx.lineTo(r * 0.9, 0); ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    function drawFireflies(t) {
      for (const p of parts) {
        const x = p.bx + Math.sin(t * p.sx + p.ph) * p.ax + Math.sin(t * p.wx + p.ph * 2.1) * 46;
        const y = p.by + Math.cos(t * p.sy + p.ph * 1.4) * p.ay + Math.cos(t * p.wy + p.ph) * 34;
        const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * p.pulse + p.ph * 3));
        const rad = p.r * 8;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, "rgba(" + p.rgb + "," + (0.55 * pulse).toFixed(3) + ")");
        g.addColorStop(0.35, "rgba(" + p.rgb + "," + (0.18 * pulse).toFixed(3) + ")");
        g.addColorStop(1, "rgba(" + p.rgb + ",0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(255,255,240," + (0.75 * pulse + 0.2).toFixed(3) + ")";
        ctx.beginPath(); ctx.arc(x, y, p.r, 0, TAU); ctx.fill();
      }
    }

    function draw(t, dt, drawStaticStars = false) {
      ctx.clearRect(0, 0, W, H);
      if (withStars) drawStars(drawStaticStars ? 0 : t); // t=0 для статических звёзд = без мерцания
      if (withDust) drawDust(t, dt);
      if (withRain) drawRain(t, dt);
      if (withSeason) {
        if (season === "spring") drawPetals(t, dt);
        else if (season === "summer") drawFireflies(t);
        else drawLeaves(t, dt);
      }
    }

    // Инициальная отрисовка: для staticStars рисуем звёзды 1 раз
    resize();
    if (staticStars) {
      draw(0, 0, true); // рисуем звёзды статично
    } else {
      draw(0, 0);
    }

    window.addEventListener("resize", () => {
      resize();
      if (REDUCED || TOUCH) draw(0, 0, staticStars);
      else if (staticStars) draw(0, 0, true); // перерисуем статичные звёзды при ресайзе
    });

    if (REDUCED || TOUCH) {
      // на мобильных и при reduced motion — статичная картинка без rAF-цикла
      return;
    }

    // Для staticStars (aurora/depth): анимируем только dust/rain/season, НЕ звёзды
    // FPS 30 для остальных эффектов
    AnimationManager.add('backgroundFx', (dt, now) => {
      const t = now / 1000;
      if (wantCursor) {
        const k = Math.min(1, dt * 6), kp = Math.min(1, dt * 3.5);
        st.x += (st.tx - st.x) * k;
        st.y += (st.ty - st.y) * k;
        st.px += (st.tpx - st.px) * kp;
        st.py += (st.tpy - st.py) * kp;
        if (glowEl) glowEl.style.transform = `translate3d(${(st.x * window.innerWidth).toFixed(1)}px, ${(st.y * window.innerHeight).toFixed(1)}px, 0)`;
        root.style.setProperty("--mx", st.px.toFixed(3));
        root.style.setProperty("--my", st.py.toFixed(3));
      }
      draw(t, dt, false); // в цикле НЕ рисуем статичные звёзды повторно
    }, 30);
  }

  // ---- часы в шапке: время и дата по Москве (UTC+3, без перевода часов) ----
  function initClock() {
    const timeEl = $("clock-time");
    const dateEl = $("clock-date");
    if (!timeEl || !dateEl) return;
    const pad = (n) => String(n).padStart(2, "0");
    function tick() {
      const d = new Date(Date.now() + 3 * 3600 * 1000);
      timeEl.textContent = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
      dateEl.textContent = `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
    }
    // будимся на границе секунды, чтобы минута менялась ровно в :00
    const schedule = () => {
      tick();
      setTimeout(schedule, 1000 - (Date.now() % 1000) + 8);
    };
    tick();
    setTimeout(schedule, 1000 - (Date.now() % 1000) + 8);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  }

  // ---- тик таймера активности в карточке Discord (#dact-time) ----
  function initActivityTimer() {
    // Clear any existing timer to prevent leaks when loadDiscord() runs again
    if (dactTimer) clearInterval(dactTimer);
    const actEl = $("dact-time");
    if (!actEl || !dactStart) return;
    function tick() {
      actEl.textContent = formatElapsed(dactStart);
    }
    tick();
    dactTimer = setInterval(tick, 1000);
  }

  // ---- музыкальный плеер: Spotify (music.spotifyPlaylist) или локальные треки (music.tracks) ----
  // Ссылка на публичный плейлист/альбом/трек или spotify:URI → URL для официального embed.
  function parseSpotifyEmbed(input) {
    const s = String(input || "").trim();
    if (!s) return null;
    let type = "playlist", id = "";
    const m = s.match(/^spotify:(playlist|album|track):([A-Za-z0-9]{22})$/i)
      || s.match(/spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(playlist|album|track)\/([A-Za-z0-9]{22})/i);
    if (m) {
      type = m[1].toLowerCase();
      id = m[2];
    } else if (/^[A-Za-z0-9]{22}$/.test(s)) {
      id = s; // голый ID — считаем плейлистом
    } else {
      return null;
    }
    return `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`;
  }

  function initPlayer() {
    const el = $("player");
    if (!el) return;
    // кнопка-ссылка на Spotify в шапке плеера (если задана в конфиге)
    const spotifyLink = $("player-spotify-link");
    if (spotifyLink && cfg.music?.spotifyLink) {
      spotifyLink.href = String(cfg.music.spotifyLink);
      spotifyLink.hidden = false;
    }
    // 1) Spotify-плейлист из конфига → официальный embed (без ключей и API)
    const spotifyUrl = parseSpotifyEmbed(cfg.music?.spotifyPlaylist);
    const spotifyEl = $("player-spotify");
    if (spotifyUrl && spotifyEl) {
      const iframe = document.createElement("iframe");
      iframe.src = spotifyUrl;
      iframe.title = "Плейлист Spotify";
      iframe.loading = "lazy";
      iframe.setAttribute("allow", "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture");
      iframe.setAttribute("allowfullscreen", "");
      spotifyEl.appendChild(iframe);
      spotifyEl.hidden = false;
      const nativeEl = $("player-native");
      if (nativeEl) nativeEl.hidden = true;
      el.classList.add("player--spotify");
      el.hidden = false;
      const stateEl = $("player-state-text");
      if (stateEl) stateEl.textContent = "spotify";
      document.documentElement.dataset.player = "1";
      document.documentElement.dataset.playerKind = "spotify";
      // сворачивание: на узких экранах стартует свёрнутым, чтобы не закрывать контент
      const collapse = $("player-collapse");
      if (collapse) {
        collapse.hidden = false;
        const setCollapsed = (on) => {
          el.classList.toggle("is-collapsed", on);
          collapse.setAttribute("aria-expanded", String(!on));
          collapse.setAttribute("aria-label", on ? "Развернуть плеер" : "Свернуть плеер");
          document.documentElement.dataset.playerKind = on ? "spotify-min" : "spotify";
        };
        setCollapsed(window.matchMedia("(max-width: 620px)").matches);
        collapse.addEventListener("click", () => setCollapsed(!el.classList.contains("is-collapsed")));
      }
      return;
    }
    // 2) Локальный список треков
    const tracks = (Array.isArray(cfg.music?.tracks) ? cfg.music.tracks : [])
      .map((t) => (typeof t === "string" ? { src: t } : t))
      .filter((t) => t && t.src);
    if (!tracks.length) { // нет треков — плеер не показываем
      el.hidden = true;
      return;
    }
    const audio = $("player-audio");
    const titleEl = $("player-title");
    const stateEl = $("player-state-text");
    const toggle = $("player-toggle");
    const range = $("player-range");
    const curEl = $("player-cur");
    const durEl = $("player-dur");
    if (!audio || !titleEl || !stateEl || !toggle || !range) return;

    // громкость: сохранённый выбор → конфиг (по умолчанию 0.5)
    const volEl = $("player-volume");
    const volValEl = $("player-vol-val");
    let storedVol = NaN;
    try {
      const raw = localStorage.getItem("player-volume");
      if (raw !== null) storedVol = Number(raw);
    } catch { /* localStorage может быть недоступен */ }
    const cfgVol = typeof cfg.music?.volume === "number" ? cfg.music.volume : 0.5;
    audio.volume = Number.isFinite(storedVol) && storedVol >= 0 && storedVol <= 100
      ? storedVol / 100
      : Math.min(1, Math.max(0, cfgVol));
    if (volEl) {
      const paintVol = () => {
        const p = Math.round(audio.volume * 100);
        volEl.value = String(p);
        volEl.style.setProperty("--p", p + "%");
        if (volValEl) volValEl.textContent = p + "%";
      };
      paintVol();
      volEl.addEventListener("input", () => {
        audio.volume = Math.min(1, Math.max(0, (Number(volEl.value) || 0) / 100));
        volEl.style.setProperty("--p", volEl.value + "%");
        if (volValEl) volValEl.textContent = volEl.value + "%";
        try { localStorage.setItem("player-volume", volEl.value); } catch { /* игнорируем */ }
      });
    }

    const fmt = (s) => {
      if (!isFinite(s) || s < 0) s = 0;
      const m = Math.floor(s / 60);
      return m + ":" + String(Math.floor(s % 60)).padStart(2, "0");
    };
    let idx = 0, seeking = false;

    el.hidden = false;
    document.documentElement.dataset.player = "1";

    function renderTrack() {
      const t = tracks[idx];
      const title = t.title || "Без названия";
      const artist = t.artist || "";
      titleEl.innerHTML = artist
        ? esc(title) + ' <span>· ' + esc(artist) + "</span>"
        : esc(title);
      el.classList.remove("is-playing");
      stateEl.textContent = "paused";
      toggle.setAttribute("aria-label", "Воспроизвести");
    }
    function setPlayingUI(on) {
      el.classList.toggle("is-playing", on);
      stateEl.textContent = on ? "playing" : "paused";
      toggle.setAttribute("aria-label", on ? "Пауза" : "Воспроизвести");
    }
    function setProgress(p) {
      range.value = String(p);
      range.style.setProperty("--p", p.toFixed(2) + "%");
    }
    function load(i, andPlay) {
      idx = (i + tracks.length) % tracks.length;
      audio.src = tracks[idx].src;
      audio.load();
      seeking = false;
      setProgress(0);
      curEl.textContent = "0:00";
      durEl.textContent = "0:00";
      renderTrack();
      if (andPlay) audio.play().catch(() => setPlayingUI(false));
    }

    toggle.addEventListener("click", () => {
      if (audio.paused) audio.play().catch(() => setPlayingUI(false));
      else audio.pause();
    });
    $("player-prev")?.addEventListener("click", () => {
      if (audio.currentTime > 3) { audio.currentTime = 0; return; } // как в плеерах: сначала в начало трека
      load(idx - 1, !audio.paused);
    });
    $("player-next")?.addEventListener("click", () => load(idx + 1, !audio.paused));

    audio.addEventListener("play", () => setPlayingUI(true));
    audio.addEventListener("pause", () => setPlayingUI(false));
    audio.addEventListener("ended", () => load(idx + 1, true));
    audio.addEventListener("loadedmetadata", () => { durEl.textContent = fmt(audio.duration); });
    audio.addEventListener("timeupdate", () => {
      if (seeking) return;
      const d = audio.duration || 0;
      curEl.textContent = fmt(audio.currentTime);
      if (isFinite(d) && d > 0) setProgress((audio.currentTime / d) * 100);
    });
    audio.addEventListener("error", () => {
      console.warn("[player] не удалось загрузить трек:", tracks[idx]?.src);
      el.classList.remove("is-playing");
      stateEl.textContent = "error";
      toggle.setAttribute("aria-label", "Воспроизвести");
    });

    range.addEventListener("pointerdown", () => { seeking = true; });
    range.addEventListener("input", () => {
      seeking = true;
      const p = Number(range.value) || 0;
      range.style.setProperty("--p", p.toFixed(2) + "%");
      const d = audio.duration || 0;
      if (isFinite(d) && d > 0) curEl.textContent = fmt((p / 100) * d);
    });
    const endSeek = () => {
      if (!seeking) return;
      seeking = false;
      const d = audio.duration || 0;
      if (isFinite(d) && d > 0) audio.currentTime = (Number(range.value) / 100) * d;
    };
    range.addEventListener("change", endSeek);
    range.addEventListener("pointerup", endSeek);

    load(0, false);

    // автозапуск: пробуем сразу; если браузер запретил звук без жеста — стартуем
    // при первом клике/нажатии клавиши вне плеера (policy autoplay браузеров).
    // Жесты по самому плееру пропускаем — им обрабатывают кнопки плеера,
    // иначе play() из fallback конфликтует с паузой в обработчике кнопки.
    if (cfg.music?.autoPlay !== false) {
      const stop = () => {
        window.removeEventListener("pointerdown", resume);
        window.removeEventListener("keydown", resume);
      };
      const resume = (ev) => {
        if (ev && ev.target && el.contains(ev.target)) return;
        stop();
        audio.play().catch(() => setPlayingUI(false));
      };
      audio.play().then(stop).catch(() => {
        window.addEventListener("pointerdown", resume);
        window.addEventListener("keydown", resume);
      });
    }
  }

  const season = detectSeason();
  initClock();
  initActivityTimer();
  initPlayer();
  document.documentElement.dataset.season = season;
  let bg = detectBg();
  if (bg === "photo" && !initPhoto(detectPhoto())) bg = "depth"; // нет картинки — откат на сияние
  document.documentElement.dataset.bg = bg;
  if (bg !== "none") initBackgroundFx(bg, season);
  if (season === "winter") {
    initGarland();
    initSnow();
  }
})();
