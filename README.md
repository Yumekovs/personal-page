<p align="center">
  <img src="assets/avatar.webp" alt="Yumekov avatar" width="120" height="120" style="border-radius: 24px; box-shadow: 0 20px 60px -20px #7c5cff;">
  <h1 align="center">Yumekov — Personal Page</h1>
  <p align="center"><b>Статическая личная страница-визитка</b> со статусами Discord/Steam, музыкальным плеером, сезонным оформлением и пасхалками.</p>
</p>

<p align="center">
  <a href="https://yumekovs.vercel.app"><img src="https://img.shields.io/badge/Live%20Demo-yumekovs.vercel.app-7c5cff?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo"></a>
  <a href="https://github.com/Yumekovs/personal-page"><img src="https://img.shields.io/badge/GitHub-Yumekovs%2Fpersonal--page-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Repo"></a>
  <img src="https://img.shields.io/badge/Static%20Site-HTML%2FCSS%2FJS-f06529?style=for-the-badge&logo=html5&logoColor=white" alt="Static Site">
  <img src="https://img.shields.io/badge/Deploy-Vercel-000?style=for-the-badge&logo=vercel&logoColor=white" alt="Deploy on Vercel">
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="MIT License">
</p>

---

## ✨ Особенности

| Категория | Детали |
|-----------|--------|
| **Статусы** | 🎮 Steam (через публичный XML / опц. Steam Web API), 💬 Discord (через Lanyard, без ключей), 🎵 Spotify (через Discord) |
| **Музыка** | Стеклянный плеер: play/pause, перемотка, громкость (память), prev/next, автозапуск, свои треки в `assets/music/` |
| **Сезоны** | Зима (гирлянда + кот-электрик + снег), весна/лето/осень — свои палитры и частицы; `prefers-reduced-motion` поддержка |
| **Фоны** | `photo` (свой WebP + дождь/звезды/виньетка), `aurora`, `season` (частицы), `depth` (параллакс), `none` — переключение `?bg=` и запоминание |
| **Пасхалки** | 3 клика по коту-электрику → скример (видео на весь экран, звук 400% через Web Audio API); клик по лампочке гирлянды — «выбивает» её |
| **Часы** | МСК (UTC+3) в шапке, автообновление каждую минуту |
| **Доступность** | Семантическая разметка, `focus-visible`, `prefers-reduced-motion`, `prefers-color-scheme`, ARIA-метки |

---

## 📸 Вид страницы

> Скриншоты добавь сюда (drag & drop в GitHub Issues → скопируй ссылки):
>
> ![Desktop](docs/screenshot-desktop.png)
> ![Mobile](docs/screenshot-mobile.png)
> ![Winter Garland](docs/screenshot-winter.png)

*(Создай папку `docs/` и положи туда скриншоты — они будут рендериться в README на GitHub)*

---

## 🗂 Структура проекта

```
site/
├── index.html                    # Разметка страницы
├── assets/
│   ├── config.js                 # 🔧 ТВОЯ конфигурация (НЕ в репо — в .gitignore)
│   ├── config.example.js         # 📋 Пример конфига — копируй в config.js
│   ├── styles.css                # Стили (CSS custom properties, анимации, responsive)
│   ├── app.js                    # Логика: рендер, запросы статусов, плеер, гирлянда, кот, скример, сезоны, фоны
│   ├── music/                    # Трек(и) .mp3 для плеера
│   ├── bg/                       # Фоновые фото .webp
│   ├── avatar.webp               # Аватар
│   └── cat-screamer.mp4          # Видео для скримера
├── api/
│   └── steam.js                  # Serverless-функция Vercel: прокси к Steam (ключ скрыт на сервере)
└── vercel.json                   # Конфиг деплоя
```

---

## ⚙️ Быстрая настройка (для форка)

### 1. Клонируй и установи
```bash
git clone https://github.com/Yumekovs/personal-page.git
cd personal-page/site
# ничего ставить не нужно — чистый HTML/JS
```

### 2. Создай свой `assets/config.js` из примера
```bash
cp assets/config.example.js assets/config.js
# или скопируй вручную через проводник / IDE
```

### 3. Открой `assets/config.js` и заполни **СВОИМИ** данными
```js
window.SITE_CONFIG = {
  // Профиль
  name: "Твоё Имя",
  handle: "@твой_ник",
  tagline: "Короткое описание / статус",
  avatar: "assets/avatar.webp",   // положи свой файл в assets/ или оставь "" для инициалов

  // Discord (живой статус — через Lanyard, БЕЗ ключей)
  // 1. Вступи на сервер: https://discord.gg/lanyard
  // 2. В Discord: Настройки → Конфиденциальность → «Показывать текущую активность»
  // 3. Узнай свой Discord ID: ПКМ по нику → Copy ID (17-19 цифр)
  discordId: "ТВОЙ_DISCORD_ID",   // или "" чтобы скрыть карточку

  // Steam (живой статус)
  // 1. Узнай SteamID64 (17 цифр): https://steamid.io
  // 2. Профиль должен быть публичным
  // 3. (Опционально) Для точного статуса в игре — добавь STEAM_API_KEY в Vercel Env
  steamId: "ТВОЙ_STEAM_ID_64",    // или "" чтобы скрыть карточку

  // GitHub (статистика на карточке)
  githubUser: "твой_github_ник",

  // Музыка (положи .mp3 в assets/music/)
  music: {
    autoPlay: true,
    volume: 0.5,
    tracks: [
      { title: "Track Name", artist: "Artist", src: "assets/music/track.mp3" },
    ],
  },

  // Сезон / Фон
  season: "auto",
  background: "photo",
  backgroundPhoto: "assets/bg/rain-city.webp",

  // Ссылки (порядок = порядок на странице)
  links: [
    { label: "GitHub", handle: "@твой_ник", url: "https://github.com/твой_ник", icon: "github" },
    { label: "Telegram", handle: "@твой_ник", url: "https://t.me/твой_ник", icon: "telegram" },
    // добавь свои...
  ]
};
```

> **Важно:**
> - `assets/config.js` в `.gitignore` — **никогда не попадёт в репозиторий**
> - Ключи (`STEAM_API_KEY`) добавляй только в **Vercel → Settings → Environment Variables**
> - Твои ID (Discord, Steam) теперь только у тебя локально и на продакшене (Vercel)

### 3. Локальный просмотр
```bash
# Просто открой index.html в браузере (статус Steam не заработает без Vercel API)
# Или с Vercel CLI (поднимет и статику, и /api/steam):
npx vercel dev
```

### 4. Деплой на Vercel (1 раз)
1. Импортируй репозиторий в Vercel (Root Directory: `site`)
2. Добавь `STEAM_API_KEY` в Environment Variables (Production) — опционально
3. Готово: каждый `git push` в `main` = новый деплой

---

## 🎮 Пасхалки (подробно)

| Действие | Результат |
|----------|-----------|
| 3 клика по **коту-электрику** (зимой) | Скример: видео `cat-screamer.mp4` на весь экран (`100vw`/`100vh`, `object-fit: cover`), звук ×4 через Web Audio API, закрывается **только** по окончании видео |
| Клик по **лампочке гирлянды** | Лампочка «выбивается» (класс `.is-broken`), через 3 сек кот прибегает и вешает новую |
| `?season=winter` в URL | Принудительно включает зимнюю тему (гирлянда + кот + снег) |
| `?bg=aurora` | Только сияние и звёзды |
| `prefers-reduced-motion` | Все анимации отключены, лампочки чинятся сами |

---

## 🛡 Безопасность и приватность

- **Нет сбора данных** — никакой аналитики, трекеров, куки
- **Секреты только в Vercel Env** — `STEAM_API_KEY` никуда в клиент не уходит
- `/api/steam` — serverless-прокси, ключ используется только на сервере
- Discord-статус через публичный Lanyard API (пользователь сам разрешил показ активности)
- Репозиторий может быть публичным — в коде нет секретов

---

## 🧰 Технологии

- **Vanilla JS (ES Modules)** — никаких бандлеров, фреймворков, зависимостей
- **CSS Custom Properties** — темизация, saisons, dark/light
- **Web Audio API** — gain ×4 для скримера
- **IntersectionObserver / ResizeObserver** — ленивая инициализация, адаптив
- **Vercel Serverless Functions** — прокси Steam API
- **GitHub Actions** — (опционально) линтинг, проверка ссылок

---

## 🤝 Контрибьютинг

PR приветствуются! Особенно:
- Новые сезонные темы / частицы
- Улучшения доступности (a11y)
- Оптимизации производительности
- Исправления багов на мобильных

```bash
# 1. Форкни репозиторий
# 2. Создай ветку: git checkout -b feat/amazing-feature
# 3. Закоммить: git commit -m "feat: add amazing feature"
# 4. Пуш: git push origin feat/amazing-feature
# 5. Открой Pull Request
```

Перед коммитом желательно прогнать:
```bash
npx prettier --write .   # если стоит prettier
# или просто проверь консоль браузера на ошибки
```

---

## 📄 Лицензия

**MIT License** — см. [LICENSE](LICENSE).

> Коротко: можешь делать что угодно (использовать, копировать, менять, продавать), просто сохрани копию лицензии и копирайт.

---

## 🔗 Полезные ссылки

- **Live:** https://yumekovs.vercel.app
- **Lanyard (Discord API):** https://github.com/Phineas/lanyard
- **Steam Web API:** https://steamcommunity.com/dev/apikey
- **SteamID Finder:** https://steamid.io
- **Vercel CLI:** https://vercel.com/docs/cli

---

<p align="center">
  Сделано с ❤️ и котиками.<br>
  <sub>Если проект полезен — поставь ⭐ на GitHub!</sub>
</p>