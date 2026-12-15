# Архитектура MCP3D

## Обзор

```
┌────────────────────────── apps/desktop (Electron) ──────────────────────────┐
│ main process: окно, диалоги файлов, safeStorage, McpManager (stdio/SSE/HTTP) │
│      ▲ contextBridge (preload, contextIsolation: true, sandbox: true)        │
│ renderer (React + Vite): App → Viewport / Outliner / Inspector / Timeline    │
│                                    └→ MCP-панель (remote через SDK)          │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               │
 packages/editor-core  packages/exporters  packages/mcp-client  packages/ui
```

## Пакеты монорепозитория

| Пакет | Ответственность |
| --- | --- |
| `@mcp3d/editor-core` | Типы `Project/SceneObject/Keyframe/AnimationClip`, Zustand-store, история (снапшоты, лимит 50), сэмплирование анимации, валидация проекта |
| `@mcp3d/mcp-client` | Обёртка официального `@modelcontextprotocol/sdk`: `connectStdio`, `connectRemote` (SSE/Streamable HTTP), `decidePermission`, `safeCallTool`, `withTimeout`, `McpLog` |
| `@mcp3d/exporters` | Построение `THREE.Object3D` из данных проекта, экспорт GLB/GLTF/OBJ/STL, импорт с объединением геометрии, валидация файлов |
| `@mcp3d/ui` | Переиспользуемые компоненты (Button, Panel, Modal, Slider, Vec3Fields, ProgressBar, Toast…) |
| `@mcp3d/desktop` | Electron main/preload + React renderer |
| `examples/mcp-server` | Демонстрационный stdio-сервер на официальном SDK |

## Ключевые решения и обоснование

**Почему Zustand, а не Redux.** Мало boilerplate, store живёт вне React — это важно: цикл рендера Three.js
читает состояние через `useEditorStore.getState()` без ре-рендеров React (60 FPS), а UI подписывается точечно.

**Почему undo/redo снапшотами.** Проект — небольшой JSON (даже 500 объектов — единицы мегабайт).
Снапшоты дают корректный undo для любых операций (материал, иерархия, ключи) без реализации обратных команд.
Лимит 50 шагов; клонирование через `JSON.parse(JSON.stringify())`.

**Синхронизация сцены.** Объекты в сторе иммутабельны, поэтому Viewport сравнивает ссылки:
создаёт/удаляет узлы только для новых объектов, а трансформы и материалы применяет к уже существующим.
Gizmo на `objectChange` пишет обратно в стор; перед началом перетаскивания пушится история.

**Анимация.** Ключи хранятся «в плоскости проекта» (objectId + property + time + value + interpolation).
`sampleClip` интерполирует position/rotation/scale (lerp + easing), Viewport применяет позу каждый кадр,
при скраббинге — вне playback. Экспорт строит `THREE.AnimationClip`: rotation конвертируется в кватернионы.

**Резолвинг внутренних пакетов.** `tsconfig.base.json` содержит `paths` на `src/index.ts` каждого пакета,
Vite и Vitest — соответствующие alias'ы, esbuild для main-пакета — `--alias`. Благодаря этому
`pnpm lint`, `pnpm typecheck`, `pnpm dev` и `pnpm test` работают на чистом клоне без предварительного `pnpm -r build`
(иначе typecheck падал на отсутствующем `dist`). Сборка пакетов идёт через `tsconfig.build.json` (`noEmit: false`).

**Сборка main-процесса.** `esbuild` собирает `main.ts`, `preload.ts` и `mcpManager.ts` в CJS-бандлы
(итог — `apps/desktop/dist/main/{main,preload}.js`). Внешними оставлены `electron` и ESM-пакеты MCP:
native `import()` сохраняется, поэтому SDK грузится корректно. Renderer работает через IPC (`mcp:connect`, `mcp:callTool`, …).
В браузере (Vite dev) доступны только удалённые транспорты — `connectRemote` вызывает тот же SDK напрямую;
для stdio панель показывает понятное объяснение вместо падения.

**Безопасность MCP.** `decidePermission` возвращает allow/confirm/deny по списку `autoApproveTools`.
`safeCallTool` (пакет) и `McpManager.callTool` (main) отказывают в вызове без `confirmed: true`.
Таймаут на вызов, ошибки конвертируются в строки, логи ограничены 200 записями.

**Секреты.** `safeStorage.encryptString` (macOS Keychain / Windows DPAPI / libsecret на Linux) с фолбэком на память.
Токен не попадает в `.mcp3d.json`.

**Ошибки.** `ErrorBoundary` вокруг приложения: пользователь видит сообщение и кнопку перезагрузки, а не stack trace.
Импорт/экспорт обёрнуты в try/catch с человекочитаемыми сообщениями и оверлеем прогресса.

**i18n.** Плоский словарь `ru`/`en` с типом `DictKey` — компилятор ловит опечатки и отсутствующие ключи.
Добавление языка = добавить объект в `dict`.

**Темы.** CSS-переменные на `:root` и `[data-theme='light']`; компоненты используют `var(--panel)` и т.п.,
Tailwind — для раскладки. Переключение мгновенное, без перезагрузки.

## Поток данных (пример: экспорт)

1. Пользователь выбирает формат → `exportSceneDetailed(objects, {format, animations, selectedId})`.
2. Пакет строит `THREE.Scene` (+ иерархию), конвертирует клипы в `AnimationClip`.
3. GLTFExporter возвращает `ArrayBuffer` (GLB) или JSON-строку (glTF).
4. Electron: base64 → IPC → `showSaveDialog` → запись файла. Браузер: `Blob` + download.

## Упаковка приложения

`electron-builder` (конфиг `apps/desktop/electron-builder.config.js`):

- в `app.asar` попадает только `dist/**` — main-процесс и MCP SDK уже в бандле esbuild, поэтому
  `node_modules` внутри пакета не нужен (и не ломается на workspace-симлинках);
- демо MCP-сервер кладётся в `extraResources`; `resolveDemoServer` подставляет путь к нему и запускает
  его через `process.execPath` с `ELECTRON_RUN_AS_NODE=1` — работает без установленного Node.js;
- артефакты: NSIS `.exe` (Windows x64), AppImage (Linux), dmg (macOS);
- `.github/workflows/release.yml` на тег `v*` собирает пакеты и публикует ассеты в GitHub Release —
  это и есть прямые ссылки на скачивание.

### Почему интерфейс собирается «классическим» скриптом

Electron открывает `dist/renderer/index.html` по протоколу `file://`. На этом протоколе Chromium
блокирует ES-модули (`<script type="module">`) из-за CORS, а абсолютные пути `/assets/...`
указывают в корень диска. Оба варианта дают пустое (чёрное) окно без единой ошибки в консоли
пользователя. Поэтому:

- `base: './'` — все ссылки в `index.html` относительные;
- `rollupOptions.output.format: 'iife'` + `inlineDynamicImports` — один самодостаточный бандл `assets/app.js`;
- плагин `mcp3d-classic-script` снимает `type="module"` и `crossorigin` с тега скрипта и ставит `defer`
  (классический скрипт в `<head>` без `defer` выполняется до появления `#root`);
- на `file://` обращение к `localStorage` бросает `SecurityError`, поэтому весь рендерер использует
  `safeStorage` (`src/renderer/storage.ts`) с фолбэком в память — иначе приложение падало до отрисовки;
- в `index.html` остаётся фолбэк: если за 8 секунд интерфейс не смонтировался, показывается
  русскоязычное сообщение с кнопкой «Перезагрузить», а не пустой экран.

Эти инварианты закреплены тестами `apps/desktop/tests/build-output.test.ts` (пути, отсутствие
`type="module"` и динамических `import()`), `tests/packaged-boot.test.ts` (собранный бандл
действительно рисует приложение в `#root` — в том числе когда `localStorage` бросает `SecurityError`) и e2e-проектом `packaged`, который открывает
собранный `index.html` по `file://` настоящим Chromium.

## Производительность

- Один `requestAnimationFrame`, `pixelRatio ≤ 2`, damping-орбита, инкрементальная синхронизация узлов.
- FPS и число вершин показаны во вьюпорте — видно деградацию на 500+ объектах.
- Импорт/экспорт асинхронные, UI показывает прогресс; тяжёлого блокирующего парсинга в главном потоке нет
  (объёмные файлы ограничены 200 МБ и валидируются до чтения).

## Тестирование

- `editor-core` — 31 тест: история, иерархия, ключи, easing, валидация,
  параметры формы, деформации, JSON, дублирование и ограничения нагрузки.
- `exporters` — 29 тестов: GLB/glTF/OBJ/STL, импорт, битые файлы, размеры и сегменты,
  неразрушающие деформации, round-trip GLB/OBJ/STL с проверкой формы и GLB-материала.
- `mcp-client` — 11 тестов, включая интеграционный запуск демо-сервера по stdio
  и отказ без подтверждения.
- `desktop` — 47 тестов: UI редактора и MCP, поля формы (Enter/blur/Escape,
  диапазоны, undo/redo, подтверждение сброса, английский интерфейс), инкрементальное
  обновление геометрии с освобождением ресурсов и сохранением иерархии; main/stdio
  интеграция, демо-сервер, 4 проверки структуры сборки и 2 запуска собранного `app.js`.
- Итого **118** unit/integration-тестов.
- `e2e` — 8 Playwright-сценариев всего: 7 сценариев редактора (в том числе
  форма и деформации) и проект `packaged`, который открывает собранный `index.html` через `file://`
  и проверяет запуск и изменение формы. Требуют установленного Chromium.

### Параметрическое редактирование фигур

- `packages/editor-core/src/geometry.ts`: единая схема размеров/сегментов примитивов,
  нормализация и ограничения нагрузки; опциональные деформации в `SceneObject`.
- `packages/exporters/src/geometry.ts`: общая фабрика BufferGeometry для вьюпорта и
  всех экспортёров. Скручивание и сужение вдоль локальной Y применяются к копии
  исходной геометрии, затем пересчитываются нормали и границы.
- `apps/desktop/src/renderer/components/ShapePanel.tsx`: числовые поля в инспекторе,
  применение по Enter/потере фокуса, сброс с подтверждением. Одна правка — один undo.
- Вьюпорт меняет только геометрию существующего узла, освобождая прежний GPU-буфер;
  трансформации, дочерние объекты и привязка gizmo сохраняются.
- Старые проекты без параметров используют прежние размеры и детализацию.
