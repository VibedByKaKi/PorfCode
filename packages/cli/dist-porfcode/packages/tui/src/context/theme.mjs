import { createComponent as createComponent2, useRenderer } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import '../../../theme/src/tui/schema.mjs';
import '../../../theme/src/tui/v1-migrate.mjs';
import { resolveThemeDocument } from '../../../theme/src/tui/resolve.mjs';
import { themeModes } from '../../../theme/src/tui/select.mjs';
import { generateSyntax } from '../../../theme/src/tui/syntax.mjs';
import { allThemes, subscribeThemes, setSystemTheme, setCustomThemes, parseTheme } from '../theme/index.mjs';
import { terminalMode, generateSystem } from '../theme/system.mjs';
import { discoverThemes } from '../theme/discovery.mjs';
import { createComponentTheme } from '../theme/component.mjs';
import { onCleanup, createMemo, createSignal, createEffect, on, onMount } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore, produce } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { createSimpleContext } from './helper.mjs';
import { useConfig, useNewDesigns } from '../config/index.mjs';
import { useStorageOptional } from './storage.mjs';
import { register } from '../devtools/index.mjs';
import { configDirectories } from '../util/config-directories.mjs';
import { CliRenderEvents2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const themePerformance = register({
  id: "theme-performance",
  title: "Theme performance"
});
function createThemeErrors() {
  let handler;
  let pending;
  return {
    emit(name, cause) {
      const event = {
        name,
        error: cause instanceof Error ? cause : new Error(String(cause))
      };
      if (handler) {
        handler(event);
        return;
      }
      pending = event;
    },
    onError(next) {
      handler = next;
      if (pending) {
        next(pending);
        pending = void 0;
      }
      return () => {
        if (handler === next) handler = void 0;
      };
    }
  };
}
const themeErrors = createThemeErrors();
const createThemeSource = (config) => ({
  async discover() {
    return discoverThemes(configDirectories(config, process.cwd()));
  },
  subscribeRefresh(refresh) {
    process.on("SIGUSR2", refresh);
    return () => process.off("SIGUSR2", refresh);
  }
});
const THEME_REFRESH_DELAYS = [250, 1e3];
const [store, setStore] = createStore({
  mode: "dark",
  lock: void 0,
  active: "opencode",
  ready: false
});
const [themeSources, setThemeSources] = createSignal(allThemes());
subscribeThemes(setThemeSources);
const themeContext = createSimpleContext({
  name: "Theme",
  init: (props) => {
    const renderer = useRenderer();
    const configState = useConfig();
    const newDesigns = useNewDesigns();
    const config = configState.data;
    const themes = props.source;
    const cache = useStorageOptional()?.store("system-theme", {
      initial: {}
    });
    setStore(produce((draft) => {
      const lock = config.theme?.mode === "dark" || config.theme?.mode === "light" ? config.theme.mode : void 0;
      const mode2 = lock ?? renderer.themeMode ?? props.mode;
      draft.mode = mode2;
      draft.lock = lock;
      draft.active = config.theme?.name || "opencode";
      draft.ready = false;
    }));
    createEffect(on(() => config.theme?.name, (name) => {
      const theme = name || "opencode";
      if (store.active === theme) return;
      setStore("active", theme);
      if (theme === "system") refreshPalette();
    }, {
      defer: true
    }));
    createEffect(() => {
      const mode2 = config.theme?.mode;
      if (mode2 === "dark" || mode2 === "light") {
        pin(mode2, false);
        return;
      }
      if (mode2 === "system" && store.lock !== void 0) free(false);
    });
    function syncCustomThemes() {
      return themes.discover().then((themes2) => {
        setCustomThemes(themes2);
      }).catch(() => setStore("active", "opencode"));
    }
    onMount(() => {
      void syncCustomThemes().finally(() => {
        tokens();
        setStore("ready", true);
      });
    });
    const cachedPalette = cache?.[0].colors;
    let palette = usablePalette(cachedPalette) ? cachedPalette : void 0;
    const applyPalette = () => {
      if (palette) setSystemTheme(generateSystem(palette, store.mode));
    };
    if (palette) {
      const mode2 = store.lock ?? renderer.themeMode ?? terminalMode(palette) ?? store.mode;
      if (store.mode !== mode2) setStore("mode", mode2);
      applyPalette();
    } else setSystemTheme(void 0);
    let canProbe = false;
    let probing = false;
    let queued = false;
    let disposed = false;
    const handlePalette = (colors) => {
      if (disposed || !usablePalette(colors)) return;
      palette = colors;
      const mode2 = store.lock ?? terminalMode(colors) ?? store.mode;
      if (store.mode !== mode2) setStore("mode", mode2);
      applyPalette();
      void cache?.[1]((draft) => {
        draft.colors = colors;
      }).catch(() => {
      });
    };
    renderer.on(CliRenderEvents2.PALETTE, handlePalette);
    function refreshPalette() {
      if (store.active !== "system") return;
      queued = true;
      if (!canProbe || probing || disposed) return;
      queued = false;
      probing = true;
      const retry = renderer.paletteDetectionStatus === "detecting";
      renderer.clearPaletteCache();
      void renderer.getPalette({
        size: 16
      }).then(handlePalette).catch(() => {
      }).finally(() => {
        probing = false;
        if (disposed || !retry && !queued) return;
        refreshPalette();
      });
    }
    function afterPaint() {
      canProbe = true;
      refreshPalette();
    }
    function apply(mode2) {
      if (store.mode !== mode2) {
        setStore("mode", mode2);
        applyPalette();
      }
      refreshPalette();
    }
    function pin(mode2 = store.mode, persist = true) {
      setStore("lock", mode2);
      apply(mode2);
      if (!persist) return;
      void configState.update((draft) => {
        draft.theme = {
          ...draft.theme,
          mode: mode2
        };
      }).catch(() => {
      });
    }
    function free(persist = true) {
      setStore("lock", void 0);
      apply(renderer.themeMode ?? store.mode);
      if (!persist) return;
      void configState.update((draft) => {
        draft.theme = {
          ...draft.theme,
          mode: "system"
        };
      }).catch(() => {
      });
    }
    const handleMode = (mode2) => {
      if (store.lock) return;
      apply(mode2);
    };
    renderer.on(CliRenderEvents2.THEME_MODE, handleMode);
    const handleThemeNotification = (sequence) => {
      if (sequence !== "\x1B[?997;1n" && sequence !== "\x1B[?997;2n") return false;
      queueMicrotask(refreshPalette);
      return false;
    };
    renderer.prependInputHandler(handleThemeNotification);
    let themeRefreshTimeouts = [];
    const refreshThemes = () => {
      for (const timeout of themeRefreshTimeouts) clearTimeout(timeout);
      themeRefreshTimeouts = THEME_REFRESH_DELAYS.map((delay) => setTimeout(() => {
        refreshPalette();
        if (delay === THEME_REFRESH_DELAYS[THEME_REFRESH_DELAYS.length - 1]) void syncCustomThemes();
      }, delay));
    };
    const unsubscribeRefresh = themes.subscribeRefresh?.(refreshThemes);
    onCleanup(() => {
      disposed = true;
      renderer.off(CliRenderEvents2.THEME_MODE, handleMode);
      renderer.off(CliRenderEvents2.PALETTE, handlePalette);
      renderer.removeInputHandler(handleThemeNotification);
      unsubscribeRefresh?.();
      for (const timeout of themeRefreshTimeouts) clearTimeout(timeout);
      themeRefreshTimeouts.length = 0;
    });
    const available = themeSources;
    const alias = (name) => name === "opencode2" && !available().opencode2 ? "opencode" : name;
    const has = (name) => Boolean(name) && available()[alias(name)] !== void 0;
    const initStarted = performance.now();
    const selected = createMemo(() => {
      const sources = available();
      const active = alias(store.active);
      const name = sources[active] ? active : "opencode";
      try {
        return loadTheme(sources[name], name, store.mode, newDesigns());
      } catch (error) {
        if (name === "opencode") throw error;
        themeErrors.emit(name, error);
        setStore("active", "opencode");
        return loadTheme(sources.opencode, "opencode", store.mode, newDesigns());
      }
    });
    const modes = () => selected().modes;
    const mode = () => selected().mode;
    const tokens = () => selected().theme;
    tokens();
    themePerformance.set("Init", `${(performance.now() - initStarted).toFixed(2)} ms`);
    const current = createComponentTheme(tokens);
    createEffect(() => renderer.setBackgroundColor(tokens().background.base));
    createEffect(() => renderer.setSelectionColors(tokens().background.selection, tokens().text.selection));
    const currentSyntax = createSyntaxStyleMemo(() => generateSyntax(tokens(), renderer.nativeScene));
    const service = {
      current,
      currentTokens: tokens,
      currentSyntax,
      get selected() {
        return alias(store.active);
      },
      all: available,
      has,
      mode,
      modes,
      supports: (requested) => modes().includes(requested),
      locked: () => store.lock !== void 0,
      lock: () => pin(mode()),
      unlock: free,
      setMode(requested = mode(), persist = true) {
        if (!modes().includes(requested)) return false;
        pin(requested, persist);
        return true;
      },
      set(requested) {
        if (!has(requested)) return false;
        const theme = alias(requested);
        setStore("active", theme);
        if (theme === "system") refreshPalette();
        void configState.update((draft) => {
          draft.theme = {
            ...draft.theme,
            name: theme
          };
        }).catch(() => {
        });
        return true;
      },
      afterPaint,
      onError: themeErrors.onError,
      get ready() {
        return store.ready;
      }
    };
    return {
      current,
      themes: service,
      get ready() {
        return service.ready;
      }
    };
  }
});
function useThemes() {
  return themeContext.use().themes;
}
function useTheme() {
  return themeContext.use().current;
}
const ThemeProvider = themeContext.provider;
function ThemeContextProvider(props) {
  const value = themeContext.use();
  const current = createComponentTheme(() => {
    const name = props.context;
    return name ? value.themes.currentTokens().surface(name) : value.current;
  });
  return createComponent2(themeContext.context.Provider, {
    get value() {
      return {
        current,
        themes: value.themes,
        ready: value.ready
      };
    },
    get children() {
      return props.children;
    }
  });
}
function usablePalette(colors) {
  return Boolean(colors && (colors.defaultBackground ?? colors.palette[0]) && (colors.defaultForeground ?? colors.palette[7]));
}
function loadTheme(source, name, requested, newDesigns) {
  const document = parseTheme(source, name, {
    newDesigns
  });
  const modes = themeModes(document);
  const mode = modes.includes(requested) ? requested : modes[0] ?? requested;
  return {
    modes,
    mode,
    theme: resolveThemeDocument(document, mode)
  };
}
function createSyntaxStyleMemo(factory) {
  const renderer = useRenderer();
  const retained = /* @__PURE__ */ new Set();
  let current;
  const release = (style) => {
    retained.add(style);
    void renderer.idle().catch(() => {
    }).finally(() => {
      if (!retained.delete(style)) return;
      style.destroy();
    });
  };
  onCleanup(() => {
    if (current) release(current);
  });
  return createMemo(() => {
    const previous = current;
    current = factory();
    if (previous) release(previous);
    return current;
  });
}

export { ThemeContextProvider, ThemeProvider, createSyntaxStyleMemo, createThemeSource, useTheme, useThemes };
