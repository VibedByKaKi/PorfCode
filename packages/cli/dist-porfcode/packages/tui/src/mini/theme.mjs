import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import '../../../theme/src/tui/schema.mjs';
import '../../../theme/src/tui/v1-migrate.mjs';
import { resolveThemeDocument } from '../../../theme/src/tui/resolve.mjs';
import { themeModes } from '../../../theme/src/tui/select.mjs';
import { generateSyntax } from '../../../theme/src/tui/syntax.mjs';
import { parseTheme, getOpenCodeTheme, allThemes, isThemeSource } from '../theme/index.mjs';
import { ansiToRgba } from '../theme/color.mjs';
import { discoverThemes } from '../theme/discovery.mjs';
import { terminalMode, generateSystem } from '../theme/system.mjs';
import { configDirectories } from '../util/config-directories.mjs';
import { dedupeWith } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';
import { RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const transparent = RGBA2.fromValues(0, 0, 0, 0);
const ansiPalette = Array.from({ length: 256 }, (_, index) => RGBA2.fromIndex(index, ansiToRgba(index)));
const palettes = /* @__PURE__ */ new WeakMap();
function srgbToLinear(value) {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}
function oklab(color) {
  const r = srgbToLinear(color.r);
  const g = srgbToLinear(color.g);
  const b = srgbToLinear(color.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  };
}
function nearestIndexed(indexed, color) {
  const target = oklab(color);
  const hit = indexed.reduce(
    (best, item) => {
      const sample = oklab(item);
      const dl = sample.l - target.l;
      const da = sample.a - target.a;
      const db = sample.b - target.b;
      const dist = dl * dl * 2 + da * da + db * db;
      return dist >= best.dist ? best : { dist, item };
    },
    { dist: Number.POSITIVE_INFINITY, item: indexed[0] }
  );
  return RGBA2.clone(hit.item);
}
function map(theme, indexed, syntax, system = false) {
  const exact = (color) => {
    if (system && color.equals(theme.text.base)) return RGBA2.defaultForeground(color);
    if (system && color.equals(theme.background.base)) return RGBA2.defaultBackground(color);
    return color;
  };
  const scrollback = (color) => {
    const value = exact(color);
    return value.a === 0 || value.intent !== "rgb" ? value : nearestIndexed(indexed, value);
  };
  syntax?.getAllStyles().forEach((style, name) => {
    syntax.registerStyle(name, {
      ...style,
      fg: style.fg && scrollback(style.fg),
      bg: style.bg && scrollback(style.bg)
    });
  });
  return {
    background: RGBA2.defaultBackground(theme.background.base),
    footer: {
      actionSecondaryText: exact(theme.text.action.secondary.base),
      actionFocusedBg: exact(theme.background.action.primary.focused),
      actionFocusedText: exact(theme.text.action.primary.focused),
      formfieldText: exact(theme.text.formfield.base),
      formfieldFocusedBg: exact(theme.background.formfield.focused),
      formfieldFocusedText: exact(theme.text.formfield.focused),
      selection: exact(theme.text.formfield.selected),
      running: exact(theme.hue.interactive[400]),
      question: exact(theme.hue.accent[400]),
      permission: exact(theme.hue.accent[400]),
      success: exact(theme.text.feedback.success.base),
      link: exact(theme.markdown.link),
      categorical: dedupeWith(
        theme.categorical.map((scale) => exact(scale[400])),
        (a, b) => a.equals(b)
      ),
      warning: exact(theme.text.feedback.warning.base),
      error: exact(theme.text.feedback.error.base),
      muted: exact(theme.text.muted),
      text: exact(theme.text.base),
      shade: exact(theme.background.raised.base),
      surface: exact(theme.background.raised.base),
      pane: exact(theme.background.raised.high),
      border: exact(theme.border.base),
      line: exact(theme.background.raised.high)
    },
    entry: {
      system: { body: scrollback(theme.text.muted) },
      user: { body: scrollback(theme.text.base) },
      assistant: { body: scrollback(theme.markdown.text) },
      reasoning: { body: scrollback(theme.text.muted) },
      tool: { body: scrollback(theme.text.muted), start: scrollback(theme.text.muted) },
      error: { body: scrollback(theme.text.feedback.error.base) }
    },
    splash: {
      left: nearestIndexed(indexed, theme.text.muted),
      right: nearestIndexed(indexed, theme.text.base),
      leftShadow: nearestIndexed(indexed, theme.background.raised.base)
    },
    block: {
      text: scrollback(theme.text.base),
      muted: scrollback(theme.text.muted),
      faint: scrollback(theme.text.faint),
      warning: scrollback(theme.text.feedback.warning.base),
      syntax,
      diffRemoved: scrollback(theme.diff.text.removed),
      diffAddedBg: scrollback(theme.diff.background.added),
      diffRemovedBg: scrollback(theme.diff.background.removed),
      diffContextBg: scrollback(theme.diff.background.context),
      diffHighlightAdded: scrollback(theme.diff.highlight.added),
      diffHighlightRemoved: scrollback(theme.diff.highlight.removed),
      diffLineNumber: scrollback(theme.diff.lineNumber.text),
      diffAddedLineNumberBg: scrollback(theme.diff.lineNumber.background.added),
      diffRemovedLineNumberBg: scrollback(theme.diff.lineNumber.background.removed)
    }
  };
}
const RUN_THEME_FALLBACK = map(
  resolveThemeDocument(parseTheme(getOpenCodeTheme()), "dark"),
  ansiPalette
);
const RUN_THEME_FALLBACK_LIGHT = map(
  resolveThemeDocument(parseTheme(getOpenCodeTheme()), "light"),
  ansiPalette
);
function monoTheme(mode) {
  const foreground = RGBA2.defaultForeground(mode === "light" ? "#000000" : "#ffffff");
  const background = RGBA2.defaultBackground(mode === "light" ? "#ffffff" : "#000000");
  return {
    background,
    footer: {
      actionSecondaryText: foreground,
      actionFocusedBg: background,
      actionFocusedText: foreground,
      formfieldText: foreground,
      formfieldFocusedBg: background,
      formfieldFocusedText: foreground,
      selection: foreground,
      running: foreground,
      question: foreground,
      permission: foreground,
      success: foreground,
      link: foreground,
      categorical: [foreground],
      warning: foreground,
      error: foreground,
      muted: foreground,
      text: foreground,
      shade: background,
      surface: background,
      pane: background,
      border: foreground,
      line: background
    },
    entry: {
      system: { body: foreground },
      user: { body: foreground },
      assistant: { body: foreground },
      reasoning: { body: foreground },
      tool: { body: foreground },
      error: { body: foreground }
    },
    splash: { left: foreground, right: foreground, leftShadow: background },
    block: {
      text: foreground,
      muted: foreground,
      faint: foreground,
      warning: foreground,
      diffRemoved: foreground,
      diffAddedBg: background,
      diffRemovedBg: background,
      diffContextBg: background,
      diffHighlightAdded: foreground,
      diffHighlightRemoved: foreground,
      diffLineNumber: foreground,
      diffAddedLineNumberBg: background,
      diffRemovedLineNumberBg: background
    }
  };
}
const RUN_THEME_MONO = monoTheme("dark");
const RUN_THEME_MONO_LIGHT = monoTheme("light");
async function resolveRunTheme(renderer, config, mono = false) {
  if (mono) {
    const mode2 = renderer.themeMode ?? await renderer.waitForThemeMode(300) ?? config?.mode;
    return mode2 === "light" ? RUN_THEME_MONO_LIGHT : RUN_THEME_MONO;
  }
  const detected = await renderer.getPalette({ size: 256 }).catch(() => void 0);
  const colors = (detected?.defaultBackground ?? detected?.palette[0]) && (detected?.defaultForeground ?? detected?.palette[7]) ? detected : palettes.get(renderer);
  if (colors) palettes.set(renderer, colors);
  const mode = (detected && terminalMode(detected)) ?? renderer.themeMode ?? (colors && terminalMode(colors)) ?? (config?.mode === "light" ? "light" : "dark");
  const name = config?.name ?? "opencode";
  if (name === "system" && !colors) {
    return mode === "light" ? RUN_THEME_FALLBACK_LIGHT : RUN_THEME_FALLBACK;
  }
  const resolved = await themeSource(name, colors, mode).then((source) => {
    const document = parseTheme(source, name);
    if (themeModes(document).includes(mode)) return resolveThemeDocument(document, mode);
  }).catch(() => void 0);
  const theme = resolved ?? resolveThemeDocument(parseTheme(getOpenCodeTheme()), mode);
  const indexed = colors ? ansiPalette.map((color, index) => colors.palette[index] ? RGBA2.fromIndex(index, colors.palette[index]) : color) : ansiPalette;
  return {
    ...map(
      theme,
      indexed,
      renderer.isDestroyed ? void 0 : generateSyntax(theme, renderer.nativeScene),
      name === "system" && resolved !== void 0
    ),
    background: RGBA2.defaultBackground(colors?.defaultBackground ?? theme.background.base)
  };
}
async function themeSource(name, colors, mode) {
  if (name === "system" && colors) return generateSystem(colors, mode);
  const { Global } = await import('../../../util/src/global.mjs');
  const custom = await discoverThemes(
    configDirectories(process.env.OPENCODE_CONFIG_DIR ?? Global.Path.config, process.cwd())
  );
  const source = custom[name] ?? allThemes()[name] ?? getOpenCodeTheme();
  return isThemeSource(source) ? source : getOpenCodeTheme();
}

export { RUN_THEME_FALLBACK, RUN_THEME_FALLBACK_LIGHT, RUN_THEME_MONO, resolveRunTheme, transparent };
