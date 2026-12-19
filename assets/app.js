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

  /* ---------- сезонное оформление ---------- */
  const SEASONS = ["winter", "spring", "summer", "autumn"];
  const REDUCED =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  /* ---------- зима: гирлянда, перегорающие лампочки и кот-электрик ---------- */
  function initGarland() {
    const W = 1200;
    const box = document.createElement("div");
    box.className = "garland";
    box.setAttribute("aria-hidden", "true");
    box.innerHTML =
      `<svg class="garland__wire" viewBox="0 0 ${W} 70" preserveAspectRatio="none">` +
      `<path></path></svg>`;
    document.body.appendChild(box);

    const path = box.querySelector("path");
    const swags = 8;
    const seg = W / swags;
    let d = "M 0 16";
    for (let i = 0; i < swags; i++) {
      const x0 = i * seg;
      d += ` Q ${(x0 + seg / 2).toFixed(1)} 60 ${(x0 + seg).toFixed(1)} 16`;
    }
    path.setAttribute("d", d);

    const L = path.getTotalLength();
    if (!L) return;

    const COLORS = [
      ["#ff5c6c", "rgba(255, 92, 108, 0.55)"],
      ["#ffd166", "rgba(255, 209, 102, 0.55)"],
      ["#3ddc84", "rgba(61, 220, 132, 0.5)"],
      ["#2ee6f6", "rgba(46, 230, 246, 0.5)"],
      ["#f472b6", "rgba(244, 114, 182, 0.5)"],
      ["#a78bfa", "rgba(167, 139, 250, 0.55)"]
    ];

    const bulbs = [];
    const N = 16;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      const pt = path.getPointAtLength(t * L);
      const el = document.createElement("span");
      el.className = "garland__bulb";
      el.style.left = ((pt.x / W) * 100).toFixed(3) + "%";
      el.style.top = (pt.y + 2).toFixed(1) + "px";
      const col = COLORS[i % COLORS.length];
      el.style.setProperty("--c", col[0]);
      el.style.setProperty("--c-soft", col[1]);
      el.style.setProperty("--d", (-i * 0.37).toFixed(2) + "s");
      box.appendChild(el);
      bulbs.push({ el, t, broken: false });
    }

    const cat = document.createElement("div");
    cat.className = "garland__cat is-idle";
    cat.textContent = "🐈";
    box.appendChild(cat);

    const pointAt = (t) => path.getPointAtLength(Math.max(0, Math.min(1, t)) * L);
    const placeCat = (t, dir) => {
      const p = pointAt(t);
      cat.style.left = ((p.x / W) * 100).toFixed(3) + "%";
      cat.style.top = Math.max(p.y, 22).toFixed(1) + "px";
      // эмодзи-кот смотрит влево → при движении вправо отражаем
      cat.style.setProperty("--flip", dir > 0 ? "-1" : "1");
    };

    let ct = 0.06;
    let dir = 1;
    placeCat(ct, dir);

    if (REDUCED) return; // при уменьшенном движении лампочки просто горят

    const spark = (t) => {
      const p = pointAt(t);
      const s = document.createElement("span");
      s.className = "garland__spark";
      s.textContent = "✨";
      s.style.left = ((p.x / W) * 100).toFixed(3) + "%";
      s.style.top = p.y.toFixed(1) + "px";
      box.appendChild(s);
      setTimeout(() => s.remove(), 950);
    };

    let nextBreak = performance.now() + 2400;
    let fixUntil = 0;
    let last = performance.now();

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      // 1) иногда перегорает случайная лампочка (максимум 2 сразу)
      if (now >= nextBreak) {
        const brokenCount = bulbs.filter((b) => b.broken).length;
        if (brokenCount < 2) {
          const lit = bulbs.filter((b) => !b.broken);
          if (lit.length) {
            const b = lit[Math.floor(Math.random() * lit.length)];
            b.broken = true;
            b.el.classList.remove("is-fixed");
            b.el.classList.add("is-broken");
          }
        }
        nextBreak = now + 4200 + Math.random() * 4500;
      }

      // 2) кот бежит к ближайшей перегоревшей и чинит её
      if (now >= fixUntil) {
        let target = null;
        for (const b of bulbs) {
          if (!b.broken) continue;
          if (!target || Math.abs(b.t - ct) < Math.abs(target.t - ct)) target = b;
        }
        if (target) {
          const diff = target.t - ct;
          const step = 0.11 * dt;
          if (Math.abs(diff) <= step + 0.004) {
            ct = target.t;
            target.broken = false;
            target.el.classList.remove("is-broken");
            target.el.classList.add("is-fixed");
            setTimeout(() => target.el.classList.remove("is-fixed"), 700);
            spark(target.t);
            fixUntil = now + 900;
            cat.classList.add("is-idle");
            cat.classList.remove("is-moving");
          } else {
            dir = diff > 0 ? 1 : -1;
            ct += step * dir;
            cat.classList.add("is-moving");
            cat.classList.remove("is-idle");
          }
        } else {
          cat.classList.add("is-idle");
          cat.classList.remove("is-moving");
        }
      }
      placeCat(ct, dir);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- зима: падающий снег ---------- */
  function initSnow() {
    const canvas = document.createElement("canvas");
    canvas.className = "snow";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0, h = 0, dpr = 1;
    const flakes = [];
    const COUNT = 68;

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
      dpr = Math.min(2, window.devicePixelRatio || 1);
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

    let last = performance.now();
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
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
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  const season = detectSeason();
  document.documentElement.dataset.season = season;
  if (season === "winter") {
    initGarland();
    initSnow();
  }
})();
