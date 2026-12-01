import '../../../theme/src/tui/schema.mjs';
import { migrateV1 } from '../../../theme/src/tui/v1-migrate.mjs';
import { migrateV1NewDesigns } from '../../../theme/src/tui/v1-migrate-new-designs.mjs';
import { parseThemeDocument } from '../../../theme/src/tui/resolve.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { DEFAULT_THEMES } from './v1.mjs';
import opencodeClassic from './assets/v2/opencode-classic.json.mjs';
import opencode from './assets/v2/opencode.json.mjs';

let customThemes = {};
let systemTheme;
const listeners = /* @__PURE__ */ new Set();
const parsed = { current: /* @__PURE__ */ new WeakMap(), newDesigns: /* @__PURE__ */ new WeakMap() };
let opencodeTheme;
let opencodeClassicTheme;
function getOpenCodeTheme() {
  opencodeTheme ??= parseThemeDocument(opencode, "opencode");
  return opencodeTheme;
}
function getOpenCodeClassicTheme() {
  opencodeClassicTheme ??= parseThemeDocument(opencodeClassic, "opencode-classic");
  return opencodeClassicTheme;
}
function listThemes() {
  const themes = {
    ...DEFAULT_THEMES,
    opencode: getOpenCodeTheme(),
    "opencode-classic": getOpenCodeClassicTheme(),
    ...customThemes
  };
  return {
    ...themes,
    system: systemTheme ?? themes.system ?? themes.opencode
  };
}
function syncThemes() {
  const themes = listThemes();
  for (const listener of listeners) listener(themes);
}
function allThemes() {
  return listThemes();
}
function isThemeSource(source) {
  if (typeof source !== "object" || source === null || Array.isArray(source)) return false;
  return "theme" in source || "base" in source;
}
function parseTheme(source, name = "theme", options = {}) {
  const cache = options.newDesigns ? parsed.newDesigns : parsed.current;
  const cached = cache.get(source);
  if (cached) return cached;
  const migrate = options.newDesigns ? migrateV1NewDesigns : migrateV1;
  const document = "theme" in source ? migrate(source) : parseThemeDocument(source, name);
  cache.set(source, document);
  return document;
}
function subscribeThemes(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function setCustomThemes(themes) {
  customThemes = Object.fromEntries(
    Object.entries(themes).filter((entry) => isThemeSource(entry[1]))
  );
  syncThemes();
}
function setSystemTheme(theme) {
  systemTheme = theme;
  syncThemes();
}

export { DEFAULT_THEMES, allThemes, getOpenCodeClassicTheme, getOpenCodeTheme, isThemeSource, parseTheme, setCustomThemes, setSystemTheme, subscribeThemes };
