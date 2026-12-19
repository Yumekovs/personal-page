/* ==========================================================================
   НАСТРОЙКИ САЙТА — пример конфигурации.
   Скопируй этот файл в config.js и заполни СВОИМИ данными.
   config.js в .gitignore — его не будет в репозитории.
   ========================================================================== */

window.SITE_CONFIG = {
  // Имя и подпись
  name: "Твоё Имя",
  handle: "@твой_ник",
  tagline: "Короткое описание / статус",
  footerName: "Твоё Имя",

  // Аватар: положи файл в assets/avatar.png/webp или укажи URL
  // "" = будут использоваться инициалы из имени
  avatar: "assets/avatar.webp",

  // ---- Discord (живой статус) ----
  // 1) Вступи на сервер https://discord.gg/lanyard (обязательно!)
  // 2) В Discord: Настройки → Конфиденциальность → «Показывать текущую активность»
  // 3) Узнай свой Discord ID: ПКМ по своему нику → Copy ID (17-19 цифр)
  // Оставь пустым "" чтобы скрыть карточку Discord
  discordId: "",

  // ---- Steam (живой статус) ----
  // Узнай SteamID64 (17 цифр): https://steamid.io
  // Профиль должен быть публичным.
  // Для точнее статуса (в какой игре сейчас) добавь STEAM_API_KEY в Vercel Env.
  // Оставь пустым "" чтобы скрыть карточку Steam
  steamId: "",

  // ---- GitHub (публичная статистика на карточке) ----
  // Твой GitHub username (для API и ссылки)
  githubUser: "твой_github_ник",
  // Запасные цифры, если GitHub API временно недоступен (лимит 60 запросов/час без токена)
  githubFallback: { repos: 0, followers: 0 },

  // ---- Оформление по сезону ----
  // "auto" — само меняется по месяцу (зима = гирлянда + кот-электрик + снег)
  // Можно принудительно: "winter" | "spring" | "summer" | "autumn"
  // Или через URL: ?season=winter
  season: "auto",

  // Фон: "depth" | "photo" | "aurora" | "season" | "none"
  // "photo" — твое фото из assets/bg/ + дождь/звезды/виньетка
  background: "photo",
  // Файл фона для режима "photo" (из assets/bg/)
  // Другие варианты: sakura.webp, aurora-lake.webp, rain-glass.webp
  backgroundPhoto: "assets/bg/rain-city.webp",

  // ---- Музыкальный плеер (внизу слева) ----
  music: {
    // Ссылка на Spotify плейлист (показывается кнопкой, embed не работает без взаимодействия)
    spotifyLink: "https://open.spotify.com/playlist/твой_плейлист",
    // Автозапуск при загрузке (браузер может требовать первое взаимодействие)
    autoPlay: true,
    // Громкость по умолчанию 0–1 (выбор пользователя запоминается в localStorage)
    volume: 0.5,
    // Локальные треки — положи .mp3 в assets/music/ и пропиши здесь
    tracks: [
      { title: "Track Name", artist: "Artist", src: "assets/music/track.mp3" },
      // { title: "Another Track", artist: "Artist", src: "assets/music/another.mp3" }
    ]
  },

  // Ссылки: сколько угодно, порядок = порядок на странице
  // icon: "github" | "telegram" | "discord" | "steam" | "twitter" | "linkedin" | "email" | "custom"
  links: [
    { label: "GitHub", handle: "@твой_ник", url: "https://github.com/твой_ник", icon: "github" },
    { label: "Telegram", handle: "@твой_ник", url: "https://t.me/твой_ник", icon: "telegram" },
    // { label: "Discord", handle: "@твой_ник", url: "https://discord.com/users/ТВОЙ_DISCORD_ID", icon: "discord" },
    // { label: "Steam", handle: "ТвойНик", url: "https://steamcommunity.com/id/ТвойНик", icon: "steam" }
  ]
};