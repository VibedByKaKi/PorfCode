import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { oklchToHex, rgbToOklch } from './color.mjs';
import { HueStep } from './schema.mjs';
import { RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const chromaticHues = ["red", "orange", "yellow", "green", "cyan", "blue", "purple"];
const categoricalTokens = [
  "secondary",
  "accent",
  "success",
  "warning",
  "primary",
  "error",
  "info"
];
const minimumChroma = 0.03;
const lightThreshold = 0.6;
const hueReferences = {
  light: {
    red: "#fca5a5",
    orange: "#fdba74",
    yellow: "#fde047",
    green: "#86efac",
    cyan: "#67e8f9",
    blue: "#93c5fd",
    purple: "#d8b4fe"
  },
  dark: {
    red: "#b91c1c",
    orange: "#c2410c",
    yellow: "#a16207",
    green: "#15803d",
    cyan: "#0e7490",
    blue: "#1d4ed8",
    purple: "#7e22ce"
  }
};
const hueAngles = Object.fromEntries(
  Object.entries(hueReferences).map(([level, colors]) => [
    level,
    Object.fromEntries(Object.entries(colors).map(([name, color]) => [name, toOklch(RGBA2.fromHex(color)).h]))
  ])
);
function migrateV1(theme) {
  const light = resolveV1(theme, "light");
  const dark = resolveV1(theme, "dark");
  if (light.background.a > 0 && dark.background.a > 0 && light.background.equals(dark.background)) {
    const lightMode = detectMode(light);
    const darkMode = detectMode(dark);
    if (lightMode === darkMode) {
      const definition = migrateMode(lightMode === "light" ? light : dark, lightMode);
      if (lightMode === "light") return { base: base(definition), light: { hue: definition.hue } };
      return { base: base(definition), dark: { hue: definition.hue } };
    }
  }
  const lightDefinition = migrateMode(light, "light");
  const darkDefinition = migrateMode(dark, "dark");
  return {
    base: base(lightDefinition),
    light: { hue: lightDefinition.hue },
    dark: darkDefinition
  };
}
function base(definition) {
  const { hue: _, ...base2 } = definition;
  return base2;
}
function detectMode(theme) {
  return luminance(theme.text) > luminance(theme.background) ? "dark" : "light";
}
function luminance(color) {
  return 0.299 * color.r + 0.587 * color.g + 0.114 * color.b;
}
function migrateMode(theme, mode) {
  const color = (key) => hex(theme[key]);
  const selected = hex(selectedForeground(theme, theme.primary));
  const destructive = hex(selectedForeground(theme, theme.error));
  const hues = inferHues(theme);
  const categorical = categoricalTokens.flatMap((token) => {
    const hue = hues.byToken[token];
    return hue ? [hue] : [];
  });
  const uniqueCategorical = categorical.filter((hue, index) => categorical.indexOf(hue) === index);
  const text = "$hue.neutral.200";
  const textMuted = "$hue.neutral.400";
  const primary = "$hue.interactive.200";
  const background = "$hue.neutral.800";
  const backgroundPanel = "$hue.neutral.700";
  const backgroundMenu = "$hue.neutral.600";
  const backgroundRaisedMax = "$hue.neutral.500";
  return referenceHues({
    hue: {
      gray: neutralScale(theme),
      ...Object.fromEntries(
        chromaticHues.flatMap((name) => {
          const match = hues.byHue[name];
          return match ? [[name, hueScale(match.color, mode)]] : [];
        })
      ),
      accent: hues.byToken.accent ? `$hue.${hues.byToken.accent}` : "$hue.gray",
      interactive: hues.byToken.primary ? `$hue.${hues.byToken.primary}` : "$hue.gray",
      neutral: "$hue.gray"
    },
    categorical: uniqueCategorical.length ? uniqueCategorical : ["neutral"],
    text: {
      base: text,
      muted: textMuted,
      action: {
        primary: {
          base: "$text.base",
          $disabled: textMuted,
          $focused: selected,
          $selected: primary
        },
        secondary: { base: "$text.muted", $hovered: "$text.base" },
        destructive: { base: destructive, $disabled: textMuted }
      },
      formfield: {
        base: text,
        $hovered: primary,
        $focused: primary,
        $pressed: primary,
        $disabled: textMuted,
        $selected: primary
      },
      feedback: {
        error: { base: color("error") },
        warning: { base: color("warning") },
        success: { base: color("success") },
        info: { base: color("info") }
      }
    },
    background: {
      base: background,
      raised: {
        base: backgroundPanel,
        high: backgroundMenu,
        max: backgroundRaisedMax
      },
      action: {
        primary: { base: "transparent", $hovered: backgroundPanel, $focused: primary, $selected: "transparent" },
        secondary: { base: "transparent" },
        destructive: { base: color("error") }
      },
      formfield: {
        base: "$background.base"
      },
      feedback: {
        error: { base: "$background.base" },
        warning: { base: "$background.base" },
        success: { base: "$background.base" },
        info: { base: "$background.base" }
      }
    },
    border: { base: color("border") },
    scrollbar: { base: color("borderActive") },
    diff: {
      text: {
        added: color("diffAdded"),
        removed: color("diffRemoved"),
        context: color("diffContext"),
        hunkHeader: color("diffHunkHeader")
      },
      background: {
        added: color("diffAddedBg"),
        removed: color("diffRemovedBg"),
        context: color("diffContextBg")
      },
      highlight: { added: color("diffHighlightAdded"), removed: color("diffHighlightRemoved") },
      lineNumber: {
        text: color("diffLineNumber"),
        background: {
          added: color("diffAddedLineNumberBg"),
          removed: color("diffRemovedLineNumberBg")
        }
      }
    },
    syntax: {
      comment: color("syntaxComment"),
      keyword: color("syntaxKeyword"),
      function: color("syntaxFunction"),
      variable: color("syntaxVariable"),
      string: color("syntaxString"),
      number: color("syntaxNumber"),
      type: color("syntaxType"),
      operator: color("syntaxOperator"),
      punctuation: color("syntaxPunctuation")
    },
    markdown: {
      text: color("markdownText"),
      heading: color("markdownHeading"),
      link: color("markdownLink"),
      linkText: color("markdownLinkText"),
      code: color("markdownCode"),
      blockQuote: color("markdownBlockQuote"),
      emphasis: color("markdownEmph"),
      strong: color("markdownStrong"),
      horizontalRule: color("markdownHorizontalRule"),
      listItem: color("markdownListItem"),
      listEnumeration: color("markdownListEnumeration"),
      image: color("markdownImage"),
      imageText: color("markdownImageText"),
      codeBlock: color("markdownCodeBlock")
    },
    "@dialog": {
      background: {
        base: dialogBackground(theme),
        action: { primary: { $hovered: "$background.raised.high" } }
      }
    }
  });
}
function dialogBackground(theme) {
  if (theme.backgroundPanel.a === 1) return "$background.raised.base";
  const visible = [theme.backgroundPanel, theme.backgroundMenu, theme.backgroundElement, theme.background].find(
    (color) => color.a > 0
  );
  if (!visible) return luminance(theme.text) > 0.5 ? "#000000" : "#ffffff";
  const [red, green, blue] = visible.toInts();
  return hexInts(red, green, blue, 255);
}
function referenceHues(theme) {
  const definitions = theme.hue;
  if (!definitions) return theme;
  const scales = /* @__PURE__ */ new Map();
  function resolve(name, chain = []) {
    const cached = scales.get(name);
    if (cached) return cached;
    if (chain.includes(name)) return;
    const value = definitions?.[name];
    if (!value) return;
    if (typeof value !== "string") {
      scales.set(name, value);
      return value;
    }
    const target = /^\$hue\.([^.]+)$/.exec(value)?.[1];
    if (!target) return;
    const scale = resolve(target, [...chain, name]);
    if (scale) scales.set(name, scale);
    return scale;
  }
  const references = /* @__PURE__ */ new Map();
  const index = (name, overwrite) => {
    const scale = resolve(name);
    if (!scale) return;
    HueStep.literals.forEach((step) => {
      const color = scale[step];
      if (!color || !overwrite && references.has(color.toLowerCase())) return;
      references.set(color.toLowerCase(), `$hue.${name}.${step}`);
    });
  };
  chromaticHues.forEach((name) => index(name, false));
  index("gray", false);
  index("accent", true);
  index("interactive", true);
  index("neutral", true);
  function replace(value) {
    if (typeof value === "string") return references.get(value.toLowerCase()) ?? value;
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replace(item)]));
  }
  return Object.fromEntries(
    Object.entries(theme).map(([key, value]) => [key, key === "hue" || key === "categorical" ? value : replace(value)])
  );
}
function inferHues(theme) {
  const colors = [
    ["accent", theme.accent],
    ["success", theme.success],
    ["warning", theme.warning],
    ["primary", theme.primary],
    ["error", theme.error],
    ["info", theme.info],
    ["secondary", theme.secondary]
  ];
  const inferred = colors.reduce(
    (result, [token, color]) => {
      const nearest = inferHue(color);
      if (!nearest) return result;
      const current = result.byHue[nearest.name];
      return {
        byHue: current && current.distance <= nearest.distance ? result.byHue : { ...result.byHue, [nearest.name]: { color, distance: nearest.distance } },
        byToken: { ...result.byToken, [token]: nearest.name }
      };
    },
    { byHue: {}, byToken: {} }
  );
  return [
    ["accent", theme.accent],
    ["primary", theme.primary]
  ].reduce((result, [token, color]) => {
    const nearest = inferHue(color);
    if (!nearest) return result;
    return {
      byHue: { ...result.byHue, [nearest.name]: { color, distance: nearest.distance } },
      byToken: { ...result.byToken, [token]: nearest.name }
    };
  }, inferred);
}
function inferHue(color) {
  const value = toOklch(color);
  if (ambiguous(color, value.c)) return;
  const reference = value.l >= lightThreshold ? hueAngles.light : hueAngles.dark;
  return chromaticHues.map((name) => ({
    name,
    distance: hueDistance(value.h, reference[name])
  })).sort((first, second) => first.distance - second.distance)[0];
}
function hueDistance(first, second) {
  const difference = Math.abs(first - second);
  return Math.min(difference, 360 - difference);
}
function ambiguous(color, chroma = toOklch(color).c) {
  return color.toInts()[3] === 0 || chroma < minimumChroma;
}
function resolveV1(theme, mode) {
  const defs = theme.defs ?? {};
  function resolveColor(value, chain = []) {
    if (value instanceof RGBA2) return value;
    if (typeof value === "string") {
      if (value === "transparent" || value === "none") return RGBA2.fromInts(0, 0, 0, 0);
      if (value.startsWith("#")) return RGBA2.fromHex(value);
      if (chain.includes(value)) throw new Error(`Circular color reference: ${[...chain, value].join(" -> ")}`);
      const next = defs[value] ?? theme.theme[value];
      if (next === void 0) throw new Error(`Color reference "${value}" not found in defs or theme`);
      return resolveColor(next, [...chain, value]);
    }
    if (typeof value === "number") return ansi(value);
    if (!value || typeof value !== "object" || !(mode in value)) throw new Error("Invalid V1 theme color");
    return resolveColor(value[mode], chain);
  }
  const resolved = Object.fromEntries(
    Object.entries(theme.theme).filter(([key]) => key !== "selectedListItemText" && key !== "backgroundMenu" && key !== "thinkingOpacity").map(([key, value]) => [key, resolveColor(value)])
  );
  const hasSelectedListItemText = theme.theme.selectedListItemText !== void 0;
  resolved.selectedListItemText = hasSelectedListItemText ? resolveColor(theme.theme.selectedListItemText) : resolved.background;
  resolved.backgroundMenu = theme.theme.backgroundMenu ? resolveColor(theme.theme.backgroundMenu) : resolved.backgroundElement;
  return {
    ...resolved,
    _hasSelectedListItemText: hasSelectedListItemText,
    thinkingOpacity: theme.theme.thinkingOpacity ?? 0.6
  };
}
function selectedForeground(theme, background) {
  if (theme._hasSelectedListItemText) return theme.selectedListItemText;
  if (theme.background.a !== 0) return theme.background;
  return 0.299 * background.r + 0.587 * background.g + 0.114 * background.b > 0.5 ? RGBA2.fromInts(0, 0, 0) : RGBA2.fromInts(255, 255, 255);
}
function hueScale(color, mode) {
  const value = toOklch(color);
  const anchor = 200;
  const endpoint = mode === "light" ? Math.max(0.97, value.l) : Math.min(0.18, value.l);
  const alpha = color.toInts()[3];
  return Object.fromEntries(
    HueStep.literals.map((step) => {
      if (step === anchor) return [step, hex(color)];
      const progress = (step - anchor) / (900 - anchor);
      const generated = oklchToHex({
        l: value.l + (endpoint - value.l) * progress,
        c: value.c * (1 - progress * 0.5),
        h: value.h
      });
      return [step, alpha === 255 ? generated : `${generated}${byte(alpha)}`];
    })
  );
}
function neutralScale(theme) {
  const anchors = neutralAnchors(theme);
  return Object.fromEntries(
    HueStep.literals.map((step) => {
      const exact = anchors.find((anchor) => anchor.step === step);
      if (exact) return [step, hex(exact.color)];
      const first = anchors[0];
      const last = anchors.at(-1);
      const [lower, upper] = step < first.step ? [first, anchors[1]] : step > last.step ? [anchors.at(-2), last] : [anchors.filter((anchor) => anchor.step < step).at(-1), anchors.find((anchor) => anchor.step > step)];
      return [step, interpolate(lower.color, upper.color, (step - lower.step) / (upper.step - lower.step))];
    })
  );
}
function neutralAnchors(theme) {
  const light = [
    { step: 200, color: theme.background },
    { step: 300, color: theme.backgroundPanel },
    { step: 400, color: theme.backgroundElement || theme.backgroundMenu },
    { step: 600, color: theme.textMuted },
    { step: 800, color: theme.text }
  ];
  return light.toReversed().map((source) => ({ ...source, step: 1e3 - source.step }));
}
function interpolate(first, second, amount) {
  const start = toOklch(first);
  const end = toOklch(second);
  const startHue = Number.isFinite(start.h) ? start.h : Number.isFinite(end.h) ? end.h : 0;
  const endHue = Number.isFinite(end.h) ? end.h : startHue;
  const hue = ((endHue - startHue) % 360 + 540) % 360 - 180;
  const generated = oklchToHex({
    l: start.l + (end.l - start.l) * amount,
    c: start.c + (end.c - start.c) * amount,
    h: startHue + hue * amount
  });
  const alpha = Math.max(
    0,
    Math.min(255, Math.round(first.toInts()[3] + (second.toInts()[3] - first.toInts()[3]) * amount))
  );
  return alpha === 255 ? generated : `${generated}${byte(alpha)}`;
}
function toOklch(color) {
  const [red, green, blue] = color.toInts();
  return rgbToOklch(red / 255, green / 255, blue / 255);
}
function hex(color) {
  return hexInts(...color.toInts());
}
function hexInts(r, g, b, a) {
  return `#${byte(r)}${byte(g)}${byte(b)}${a === 255 ? "" : byte(a)}`;
}
function byte(value) {
  return value.toString(16).padStart(2, "0");
}
function ansi(code) {
  if (code < 16) {
    const colors = [
      "#000000",
      "#800000",
      "#008000",
      "#808000",
      "#000080",
      "#800080",
      "#008080",
      "#c0c0c0",
      "#808080",
      "#ff0000",
      "#00ff00",
      "#ffff00",
      "#0000ff",
      "#ff00ff",
      "#00ffff",
      "#ffffff"
    ];
    return RGBA2.fromHex(colors[code] ?? "#000000");
  }
  if (code < 232) {
    const index = code - 16;
    const value = (part) => part === 0 ? 0 : part * 40 + 55;
    return RGBA2.fromInts(value(Math.floor(index / 36)), value(Math.floor(index / 6) % 6), value(index % 6));
  }
  if (code < 256) {
    const gray = (code - 232) * 10 + 8;
    return RGBA2.fromInts(gray, gray, gray);
  }
  return RGBA2.fromInts(0, 0, 0);
}

export { base, byte, categoricalTokens, chromaticHues, detectMode, dialogBackground, hex, inferHues, migrateV1, referenceHues, resolveV1, selectedForeground, toOklch };
