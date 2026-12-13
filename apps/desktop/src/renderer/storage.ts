/**
 * Безопасная обёртка над localStorage.
 *
 * В Electron интерфейс открывается по file://, где обращение к localStorage бросает SecurityError
 * (непрозрачный origin). Раньше это происходило прямо в рендере и приложение падало до первой
 * отрисовки — пользователь видел пустое окно. Теперь при недоступном localStorage данные живут
 * в памяти (теряются при закрытии, но приложение работает), а автозагрузка проекта всё равно
 * дублируется в файл через main-процесс.
 */
const memory = new Map<string, string>();

function localStorageOrNull(): Storage | null {
  try {
    // Обращение к свойству может бросить SecurityError — проверяем именно доступом.
    const storage = globalThis.localStorage;
    if (!storage) return null;
    const probe = '__mcp3d_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

let backend: Storage | null | undefined;

function store(): Storage | null {
  if (backend === undefined) backend = localStorageOrNull();
  return backend;
}

/** true, если данные сохраняются между запусками (иначе только в памяти). */
export function isPersistent(): boolean {
  return store() !== null;
}

export const safeStorage = {
  get(key: string): string | null {
    const persistent = store();
    if (persistent) {
      try { return persistent.getItem(key); } catch { /* игнорируем */ }
    }
    return memory.get(key) ?? null;
  },
  set(key: string, value: string): void {
    memory.set(key, value);
    const persistent = store();
    if (persistent) {
      try { persistent.setItem(key, value); } catch { /* переполнение квоты — не роняем UI */ }
    }
  },
  remove(key: string): void {
    memory.delete(key);
    const persistent = store();
    if (persistent) {
      try { persistent.removeItem(key); } catch { /* игнорируем */ }
    }
  },
};
