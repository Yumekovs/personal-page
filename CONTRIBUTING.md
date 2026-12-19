# Contributing Guide

Спасибо за интерес к проекту! Любые вклады приветствуются: баг-репорты, фичи, исправления опечаток, улучшения доступности, производительности, документации.

## 🚀 Быстрый старт

```bash
# 1. Форкни репозиторий на GitHub
# 2. Клонируй свой форк
git clone https://github.com/ТВОЙ_НИК/personal-page.git
cd personal-page/site

# 3. Создай ветку для изменений
git checkout -b feat/amazing-feature
# или
git checkout -b fix/bug-description

# 4. Внеси изменения
# (редактируй assets/config.js, assets/styles.css, assets/app.js, index.html)

# 5. Проверь локально
# Открой index.html в браузере или запусти:
npx vercel dev

# 6. Закоммить и запушь
git add -A
git commit -m "feat: add amazing feature"
git push origin feat/amazing-feature

# 7. Открой Pull Request на GitHub
```

## 📝 Правила коммитов

Используй [Conventional Commits](https://www.conventionalcommits.org/):

| Тип | Описание |
|-----|----------|
| `feat:` | Новая функциональность |
| `fix:` | Исправление бага |
| `docs:` | Изменения только в документации |
| `style:` | Форматирование, пробелы, точка с запятой (без изменения логики) |
| `refactor:` | Рефакторинг кода |
| `perf:` | Улучшение производительности |
| `test:` | Добавление/исправление тестов |
| `chore:` | Обновление зависимостей, конфигов, CI |
| `revert:` | Откат предыдущего коммита |

**Примеры:**
```
feat: add winter garland cat electrician easter egg
fix: screamer video not covering full screen on mobile
docs: update README with setup instructions
style: format CSS with consistent spacing
refactor: extract cat hitbox logic to separate function
perf: reduce animation frame rate on low-end devices
```

## ✅ Чек-лист перед PR

- [ ] Код работает в браузере (нет ошибок в консоли)
- [ ] Проверил на мобильном (DevTools device toolbar: iPhone SE, iPad, Galaxy)
- [ ] Учёл `prefers-reduced-motion: reduce` (анимации отключаются)
- [ ] Учёл `prefers-color-scheme: dark/light` (если менял цвета)
- [ ] Семантическая HTML-разметка, есть `aria-*` где нужно
- [ ] `focus-visible` стили для интерактивных элементов
- [ ] Нет хардкода секретов/ключей (только в `assets/config.js` или Vercel Env)
- [ ] Обновил README / документацию, если изменил пользовательские настройки
- [ ] Коммиты соответствуют Conventional Commits

## 🎨 Стиль кода

- **JS:** ES Modules (`import`/`export`), `const`/`let`, стрелочные функции, optional chaining (`?.`), nullish coalescing (`??`)
- **CSS:** Custom Properties для тем, BEM-похожие классы (`.block__element--modifier`), мобильный-first media queries
- **HTML:** Семантические теги, `aria-label`/`aria-hidden`, валидная разметка

Инструменты (если добавишь `package.json`):
```bash
npx prettier --write .        # форматирование
npx eslint .                  # линтинг JS
npx stylelint "assets/**/*.css"  # линтинг CSS
```

## 🐛 Баг-репорты

Создай Issue по шаблону **Bug Report** с:
- Чёткими шагами воспроизведения
- Ожидаемым vs фактическим поведением
- Скриншотами/видео
- Окружением (OS, Browser, Device, Screen size)
- Логами консоли / сетевыми ошибками

## ✨ Feature Requests

Создай Issue по шаблону **Feature Request** с:
- Описанием проблемы/потребности
- Предлагаемым решением
- Альтернативами
- Ссылками на референсы (если есть)

## 🔒 Безопасность

Если нашёл уязвимость — **не создавай публичный Issue**. Напиши мне напрямую (GitHub Security Advisory или в личку).

## ❓ Вопросы

- Открой **Discussion** на GitHub (вкладка Discussions)
- Или создай Issue с меткой `question`

---

**Правило:**будь добр к другим контрибьюторам. Мы все учимся. 🤝