# Сайт (личная страница-визитка)

Статическая страница + одна serverless-функция на Vercel для статуса Steam.

## Структура

```
site/
├── index.html          # разметка
├── assets/
│   ├── config.js       # ВСЕ настройки: имя, ссылки, ID Steam/Discord
│   ├── styles.css      # оформление
│   └── app.js          # логика: рендер + запросы статусов
├── api/
│   └── steam.js        # /api/steam — прокси к Steam (ключ скрыт на сервере)
```

## Настройка статусов

### Discord (без ключей)
1. Зайди на сервер **Lanyard**: https://discord.gg/lanyard (обязательно, иначе API не отдаёт статус).
2. Discord → Настройки → Конфиденциальность → включи «Показывать текущую активность».
3. Впиши свой Discord ID в `assets/config.js` → `discordId`.
4. Статус, игра/активность и Spotify обновляются автоматически раз в минуту.

### Steam
1. Узнай SteamID64 (17 цифр): https://steamid.io — например `76561198...`
2. Впиши его в `assets/config.js` → `steamId`.
3. Профиль должен быть публичным. Без ключа статус берётся из публичного XML-профиля.
4. (Опционально, точнее) Добавь ключ Steam Web API в Vercel:
   Project → Settings → Environment Variables → `STEAM_API_KEY` → Redeploy.
   Ключ: https://steamcommunity.com/dev/apikey

Ключи и ID можно оставить пустыми — карточки покажут «не настроен» и сайт всё равно откроется.

## Локальный просмотр

Без Node.js можно открыть `index.html` двойным кликом (статус Steam при этом не загрузится,
т.к. `/api/steam` работает только на Vercel). С Node.js:

```powershell
npx vercel dev     # поднимет и статику, и /api
```

## Деплой

Репозиторий на GitHub подключён к Vercel: каждый `git push` в `main` = новый деплой.

```powershell
git add -A
git commit -m "update site"
git push
```

## Сезонное оформление

Тема выбирается сама по месяцу (ssets/app.js, detectSeason):
- зима (дек–фев) — гирлянда с лампочками, снег на карточках и плитках, падающий снег и кот-электрик: клик по лампочке её «выбивает», кот прибегает и вешает новую;
- весна (мар–май), лето (июн–авг), осень (сен–ноя) — свои палитры.

Принудительно: ?season=winter|spring|summer|autumn в адресе или season в ssets/config.js.
При prefers-reduced-motion анимации отключаются, лампочки чинятся сами.
