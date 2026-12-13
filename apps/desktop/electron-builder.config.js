/**
 * Конфигурация упаковки. Вынесена из package.json, потому что electron-builder
 * мержит свою логику с этим объектом — объект обязан быть сериализуемым, без функций.
 */
const repoRoot = __dirname + '/../..';

module.exports = {
  // Явные ключи упрощают чтение конфига и позволяют CI переопределять значения.
  appId: 'dev.mcp3d.editor',
  productName: 'MCP3D',
  copyright: 'Copyright © MCP3D',
  directories: { output: 'release', buildResources: 'build' },
  // Только собранные артефакты: main и SDK MCP уже в бандле, node_modules не нужен.
  files: ['dist/**/*', '!**/*.map'],
  asar: true,
  // electron скачивается не из GitHub, если он недоступен (корпоративный прокси/зеркало).
  electronDownload: process.env.ELECTRON_MIRROR ? { mirror: process.env.ELECTRON_MIRROR } : undefined,
  extraResources: [{ from: `${repoRoot}/examples/mcp-server/dist`, to: 'examples/mcp-server/dist' }],
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    artifactName: 'MCP3D-${version}-Windows-${arch}.${ext}',
    icon: 'build/icon.ico',
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'MCP3D',
    deleteAppDataOnUninstall: false,
  },
  linux: {
    target: ['AppImage'],
    category: 'Graphics',
    artifactName: 'MCP3D-${version}-Linux-${arch}.${ext}',
    icon: 'build/icon.png',
  },
  mac: { target: ['dmg'], category: 'public.app-category.graphics-design', artifactName: 'MCP3D-${version}-macOS-${arch}.${ext}' },
};
