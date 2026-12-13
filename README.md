# MCP3D — 3D-редактор для новичков и небольших команд

Десктопное приложение (Electron + React + Three.js) для создания 3D-сцен из примитивов, импорта моделей,
настройки материалов и света, ключевой анимации с экспортом в GLB, а также подключения **MCP-серверов**
(локальных по stdio и удалённых по SSE/HTTP) с безопасным вызовом инструментов.

## Готовое приложение

| Платформа | Ссылка |
| --- | --- |
| Windows x64 (установщик `.exe`, 81 МБ) | https://github.com/bogdankabakov34-lang/cs/releases/download/v1.0.0/MCP3D-1.0.0-Windows-x64.exe |
| Linux x64 (AppImage, 111 МБ) | https://github.com/bogdankabakov34-lang/cs/releases/download/v1.0.0/MCP3D-1.0.0-Linux-x86_64.AppImage |
| SHA256 | https://github.com/bogdankabakov34-lang/cs/releases/download/v1.0.0/SHA256SUMS.txt |

```text
43aa863a4725cd6ee57c5c5cb6fa2e93af33ee0b5c6133cbf54f7dd52113fc8d  MCP3D-1.0.0-Windows-x64.exe
ae772a9d06bdd19bc903aad8df5d10d8579526530d76626212005fdeef39dc33  MCP3D-1.0.0-Linux-x86_64.AppImage
```

Установка Windows: скачать `.exe` → запустить → выбрать папку → готово (ярлык на рабочем столе).

Инсталлятор подписан не будет (самоподпись) — Windows может показать предупреждение SmartScreen:
«Подробнее» → «Выполнить в любом случае». Контрольные суммы `SHA256SUMS.txt` лежат в том же релизе.
Сборка: workflow `Release` (тег `v*`), `electron-builder` + NSIS.

Демо MCP-сервер входит в пакет (`resources/examples/mcp-server`), поэтому кнопка «Добавить демо-сервер»
работает сразу после установки, **без Node.js на компьютере**.

## Быстрый старт (≈ 5 минут)

Требования: **Node.js ≥ 20**, **pnpm 9** (`corepack enable` включит нужную версию автоматически).

```bash
corepack enable            # активирует pnpm@9 из package.json
pnpm install               # установка всех пакетов монорепозитория
pnpm dev                   # Vite dev-сервер: http://localhost:5173 (сборка пакетов не требуется)
```

`pnpm dev` и `pnpm test` работают сразу после установки: внутренние пакеты (`@mcp3d/*`) подключаются
к исходникам через alias'ы Vite/TypeScript, предварительный `pnpm build` не нужен.

Если установка Electron падает в вашем окружении (нет сети до CDN, сертификаты прокси), используйте
`pnpm install --ignore-scripts` — это не мешает линту, сборке и тестам; для запуска desktop-версии
Electron потребуется доустановить отдельно.

Полная сборка (пакеты + Electron main + рендерер):

```bash
pnpm build
```

Открыть UI редактора в браузере можно сразу после `pnpm dev`. Полноценный десктоп-режим
(нативные диалоги файлов, локальные stdio MCP-серверы, ключница ОС):

```bash
pnpm dev:electron      # поднимет Vite и Electron вместе (нужен графический сеанс)
```

Если Electron в вашем окружении не запускается (например, сервер без дисплея), используйте браузерный режим:
в нём доступно всё, кроме нативных диалогов файлов и локальных stdio-серверов.

Демо MCP-сервер собирается вместе с `pnpm build`:

```bash
node examples/mcp-server/dist/index.js     # stdio, инструменты create_cube / list_scene_objects / export_glb
```

## Что уже работает

| Сценарий | Как проверить |
| --- | --- |
| Создание примитивов (куб, сфера, цилиндр, плоскость, конус) | верхняя панель → «Куб» и т.п. |
| Перемещение/поворот/масштаб gizmo + поля инспектора | выбрать объект, клавиши W/E/R |
| Материал: цвет, металличность, шероховатость, прозрачность | правая панель «Инспектор» |
| Свет и камера | меню «💡 Свет», орбита/зум во вьюпорте |
| Импорт GLB / GLTF / OBJ / STL | «⬇ Импорт» — геометрия реально загружается в сцену |
| Экспорт GLB/GLTF с материалами и анимацией, OBJ/STL без анимации | «⬆ Экспорт» |
| Анимация: 2+ ключа, play/pause, loop, интерполяция, scrub | нижняя панель «Таймлайн» |
| Undo/redo, автосохранение, `.mcp3d.json` | Ctrl+Z/Ctrl+Y, Ctrl+S |
| MCP: добавить сервер, подключить, увидеть tools/resources/prompts, вызвать с подтверждением | «🔌» в верхней панели |
| Тёмная/светлая тема, RU/EN, онбординг из 5 шагов | верхний правый угол |

Готовый пример: `examples/projects/demo.mcp3d.json` (куб прыгает, сфера вращается) — кнопка «🎬 Загрузить демо».

## CI

`.github/workflows/ci.yml` — два job'а:

- **verify**: `pnpm install --frozen-lockfile --ignore-scripts` → `lint` → `typecheck` → `build` → `test`.
- **e2e**: установка Chromium → `pnpm test:e2e` (6 сценариев Playwright); отчёт сохраняется артефактом.

`--ignore-scripts` используется, потому что линту, сборке и тестам не нужны бинари Electron/Playwright,
а их загрузка в CI — лишний источник флаки. Для локальной desktop-разработки обычный `pnpm install`.

## Скрипты

```bash
pnpm lint         # строгая проверка типов во всех пакетах
pnpm typecheck    # то же, отдельной командой
pnpm test         # Vitest: 84 unit/integration-теста (включая реальный stdio MCP-сервер)
pnpm build        # tsc + Vite + Electron main
pnpm test:e2e     # Playwright (нужен `pnpm --filter @mcp3d/desktop exec playwright install chromium`)
pnpm start        # сборка + запуск Electron
pnpm --filter @mcp3d/desktop dist:win    # NSIS-инсталлятор Windows (.exe)
pnpm --filter @mcp3d/desktop dist:linux  # AppImage
```

## Структура

```
apps/desktop            Electron main/preload + React-редактор (Vite, Tailwind)
  src/main              окно, диалоги файлов, safeStorage, менеджер MCP (stdio/SSE/HTTP)
  src/renderer          App, Viewport (Three.js), Outliner, Inspector, Timeline, MCP-панель, онбординг
  e2e                   Playwright-сценарии
packages/editor-core    типы проекта, Zustand-store, undo/redo, интерполяция, валидация
packages/mcp-client     официальный MCP SDK: stdio/SSE/HTTP, разрешения, таймауты, логи
packages/exporters      Three.js GLTF/GLB/OBJ/STL импорт и экспорт
packages/ui             компоненты интерфейса (Button, Panel, Modal, Slider, …)
examples/mcp-server     демо MCP-сервер (stdio)
examples/projects       демо-проект .mcp3d.json
```

Подробности решений — в [ARCHITECTURE.md](./ARCHITECTURE.md), допущения — в [ASSUMPTIONS.md](./ASSUMPTIONS.md).

## Горячие клавиши

`Ctrl+Z` / `Ctrl+Shift+Z` — undo/redo · `Ctrl+S` — сохранить · `Ctrl+O` — открыть · `W/E/R` (1/2/3) — gizmo ·
`Space` — play/pause · `Delete` — удалить объект · двойной клик по имени — переименовать · `?` — справка.

## MCP: безопасность

- Инструмент вызывается **только** после явного подтверждения в диалоге (показываются аргументы, оценка риска, результат).
- Авто-разрешение задаётся на уровне сервера списком инструментов (по умолчанию — пусто).
- Таймаут на каждый вызов, логи в панели, понятные сообщения об ошибках — приложение не падает.
- Токены удалённых серверов не пишутся в проект; в Electron используются через `safeStorage` (ключница ОС).
- Локальный stdio-сервер запускается только по вашей команде из конфигурации сервера.

## Известные ограничения

- Импорт объединяет геометрию файла в один объект (иерархия мешей — в roadmap).
- Тайминги анимации в экспортируемом glTF — линейные (интерполяция в редакторе поддерживает ease-*).
- Локальные stdio MCP-серверы доступны только в Electron; в браузере — SSE/HTTP.
- Playwright-сценарии требуют установки браузера (`pnpm exec playwright install chromium`).

## Roadmap

Скульптинг · boolean-операции · node-based материалы · PBR-рендер и тени высокого качества ·
мультиплеер · мобильные клиенты · импорт FBX/USDZ · иерархия мешей при импорте · экспорт с ease-кривыми.
