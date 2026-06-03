<!-- Статус валидации: N/A — QA-evidence запись, не план-функция. -->
# QA Evidence — QA-SHELL-001 · editorial-shell грузится (Sprint 0)

| Поле | Значение |
|---|---|
| **QA-ID** | `QA-SHELL-001` (Sprint 0 scope — нейтральный editorial-shell; полный role-aware shell → Sprint 1) |
| **Req IDs** | `REQ-GLOB-001`, `REQ-SHELL-001` (частично) |
| **Закрывает AC** | `AC1` (Sprint 0) |
| **Дата прогона** | 2026-06-04 |
| **Build (commit)** | `4cf1443` |
| **Seed (name@version)** | `N/A` (seed появляется в Фазе 2) |
| **App version** | `0.1.0` |
| **Окружение** | node v22.22.0 · macOS (darwin 24.6) · команды: `next dev`, `next start`, `next build`, `vitest run` (из `deal-os/`) |
| **Исполнитель** | агент (роль Tech Lead + QA) |

## Шаги
1. `npx next dev` из `deal-os/` → запросить `GET /`.
2. Проверить `<title>` и `<h1>` на `/`.
3. Контроль негатива: `GET /nonexistent-xyz`.
4. `npx next build` → проверить, что `/` строится как app-route.
5. `npx vitest run` → smoke `tests/qa-shell-001.test.tsx`.

## Ожидается
- `/` грузится (200), первый экран — нейтральный editorial-shell по Design System Tokens v1 (белый/золото/serif/hairline), serif-заголовок, `lang="ru"`.
- Нет landing/hero/AI-magic и остатков scaffold (Deploy/Vercel/«To get started»).
- Несуществующий путь → 404 (роутинг корректен, а не «всё 200»).
- Build даёт `Route (app) /`. Smoke зелёный.

## Фактически
- `GET /` → **200**; `<title>Sales OS Command Center</title>`; `<h1 class="… font-serif …">Sales OS Command Center</h1>`.
- `GET /nonexistent-xyz` → **404** (контроль пройден).
- `next build` → `Route (app) ┌ ○ /  └ ○ /_not-found` (4 static pages).
- `next start` (прод) → `/` **200** с тем же контентом.
- `vitest run` → **5 passed (5)**: masthead, foundation-копия + `v0.1.0`, палитра статусов (текст, не только цвет), serif + токен-утилиты, отсутствие landing/scaffold-маркеров.

## Результат
**PASS** — `dev / → 200 (serif H1 «Sales OS Command Center»); /nonexistent → 404; build Route (app) /; vitest 5/5.`

## Доказательства
- Сборка: `Route (app) ┌ ○ /` (вывод `next build`, commit `4cf1443`).
- Smoke: `deal-os/tests/qa-shell-001.test.tsx` — 5 passed.
- Токены/шрифты: `deal-os/src/app/globals.css` (@theme), `deal-os/src/app/layout.tsx:5-17` (Source Serif 4 + Inter, кириллица, lang=ru).
- AuditLog/AnalyticsEvent ID: `N/A` (write-helper — Фаза 4).

## Заметки
- Коллизия `App/`↔`app/` (case-insensitive APFS) ломала именно `next dev` (прод собирался верно). Снято переносом app в `deal-os/` (раскладка В). Скриншот не прилагается (headless-проверка по HTTP/HTML); для нетехнического demo-readout (AC8, Фаза 6) будет визуальный артефакт.
