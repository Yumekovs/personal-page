/* ==========================================================================
   НАСТРОЙКИ САЙТА — правь только этот файл.
   После правок: git add -A && git commit -m "update config" && git push
   ========================================================================== */

window.SITE_CONFIG = {
  // Имя и подпись
  name: "Yumekov",
  handle: "@Yumekovs",
  tagline: "Code enthusiast & memecoin scalper",
  footerName: "Yumekov",

  // Аватар: ссылка на картинку или "" (тогда будут инициалы).
  // Можно положить файл в assets/avatar.png и указать "assets/avatar.png".
  avatar: "assets/avatar.webp",

  // ---- Discord (живой статус) ----
  // 1) Зайди на сервер https://discord.gg/lanyard (обязательно, иначе статус не читается)
  // 2) Включи в Discord: Настройки → Конфиденциальность → «Показывать текущую активность»
  // 3) Вставь свой Discord ID (число, 17-19 цифр)
  discordId: "1392439274368143401",

  // ---- Steam (живой статус) ----
  // Вставь SteamID64 — 17 цифр. Узнать: https://steamid.io
  // Профиль должен быть публичным. Ключ API не обязателен,
  // но если добавишь STEAM_API_KEY в переменные Vercel — данные точнее.
  steamId: "76561198839102084",

  // ---- GitHub (публичная статистика на карточке) ----
  githubUser: "Yumekovs",
  // запасные цифры, если GitHub API временно недоступен (лимит 60 запросов/час без токена)
  githubFallback: { repos: 8, followers: 0 },

  // ---- Оформление по сезону ----
  // "auto" — само меняется по месяцу: зима = гирлянда, снег, кот-электрик;
  // весна / лето / осень — свои палитры. Можно указать вручную:
  // "winter" | "spring" | "summer" | "autumn" или ?season=... в адресе.
  season: "auto",

  // Фон: "depth" (сияние, звёзды, пылинки, параллакс) или "photo" (фото + дождь + звёзды;
  // зимой дождь убирается — вместо него снег);
  // "aurora" — северное сияние + звёзды (спокойнее); "season" — сезонные частицы
  // (лепестки/светлячки/листья/снег) + свет за курсором; "none" — старый тёмный градиент.
  // Для предпросмотра: ?bg=aurora|depth|season|photo|none или ?photo=<имя из assets/bg/>
  background: "photo",
  // Фото для режима "photo" (можно указать имя файла в assets/bg/ через ?photo=...)
  // Другие варианты: sakura, aurora-lake, rain-glass
  backgroundPhoto: "assets/bg/rain-city.webp",

  // ---- Музыкальный плеер (внизу слева) ----
  // Сейчас играет локальный плейлист tracks (с автозапуском и громкостью).
  // Spotify-embed нельзя ни запустить автоматически, ни изменить громкость (ограничение Spotify),
  // поэтому ссылка на плейлист Spotify просто показывается кнопкой в плеере.
  // Чтобы вернуть embed: впиши ссылку в spotifyPlaylist (пустая строка = embed выключен).
  music: {
    spotifyPlaylist: "",
    spotifyLink: "https://open.spotify.com/playlist/1xaDzu8lf0k36a9Y7VKC72",
    // Автозапуск при загрузке страницы. Браузер может разрешить звук только после первого
    // клика/нажатия клавиши — тогда музыка начнётся сразу после первого взаимодействия.
    autoPlay: true,
    // Громкость по умолчанию, 0–1 (50% = 0.5). Пользователь меняет слайдером, выбор запоминается.
    volume: 0.5,
    // Локальный плейлист: Kevin MacLeod, CC BY 4.0 (см. README «Музыка»).
    tracks: [
      { title: "Floating Cities", artist: "Kevin MacLeod", src: "assets/music/floating-cities.mp3" },
      { title: "Late Night Radio", artist: "Kevin MacLeod", src: "assets/music/late-night-radio.mp3" },
      { title: "Lightless Dawn", artist: "Kevin MacLeod", src: "assets/music/lightless-dawn.mp3" }
    ]
  },

  // Ссылки: сколько угодно, порядок = порядок на странице
  links: [
    { label: "GitHub", handle: "@Yumekovs", url: "https://github.com/Yumekovs", icon: "github" },
    { label: "Telegram", handle: "@Yumekovs", url: "https://t.me/Yumekovs", icon: "telegram" },
    { label: "Discord", handle: "@yumekovs", url: "https://discord.com/users/1392439274368143401", icon: "discord" },
    { label: "Steam", handle: "Yumekov", url: "https://steamcommunity.com/id/Yumekov", icon: "steam" }
  ]
};
