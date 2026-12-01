import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createBindingLookup } from '../../../../node_modules/.bun/@opentui_keymap@0.9.12_d4fca1f84f8e9c2c/node_modules/@opentui/keymap/src/extras/index.mjs';
import { Mode } from '../../../schema/src/vcs.mjs';
import { createContext, useContext, createMemo, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore, reconcile } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { safeWatch } from '../util/watch.mjs';
import { lstatSync, existsSync, realpathSync } from 'node:fs';
import path__default from 'path';
import { KeybindOverrides, toBindingConfig, parse, defaultValue, bindingDefaults } from './keybind.mjs';
import { Literals, Union, String, Struct, optional, Record, Any, Literal, Boolean, Int, isGreaterThan, optionalKey, Finite, isGreaterThanOrEqualTo, isLessThanOrEqualTo, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const AttentionSoundName = Literals(["default", "question", "permission", "error", "done", "subagent_done"]);
const MiniWorkSpinner = Literals(["block-soft-slide", "block-soft-sweep", "block-low-comet", "block-low-duet", "block-shuttle", "block-bridge", "block-squeeze", "small-toggle", "square-toggle", "grow-shrink", "quadrant-orbit", "crosshatch", "density-wave", "seed"]);
const Plugin = Union([String, Struct({
  package: String.annotate({
    description: "Plugin package name or path"
  }),
  options: optional(Record(String, Any)).annotate({
    description: "Options passed to the plugin"
  })
})]);
const DiffSource = Union([Mode, Literal("turn")]);
const Cursor = Struct({
  style: optional(Literals(["block", "underline", "line", "default"])).annotate({
    description: "Cursor shape. Use 'default' to preserve the terminal setting"
  }),
  blinking: optional(Boolean).annotate({
    description: "Whether the cursor blinks. Has no effect when style is 'default'"
  })
}).annotate({
  description: "Terminal cursor settings"
});
const Info = Struct({
  theme: optional(Struct({
    name: optional(String).annotate({
      description: "Theme name"
    }),
    mode: optional(Literals(["system", "dark", "light"])).annotate({
      description: "Color mode; 'system' follows the terminal"
    })
  })).annotate({
    description: "Color theme settings"
  }),
  keybinds: optional(KeybindOverrides).annotate({
    description: "Custom key bindings"
  }),
  plugins: optional(ArraySchema(Plugin)).annotate({
    description: "Ordered plugin enablement directives and external package declarations"
  }),
  leader: optional(Struct({
    timeout: optional(Int.check(isGreaterThan(0))).annotate({
      description: "Time in milliseconds to wait for a key after the leader key"
    })
  })).annotate({
    description: "Leader key behavior"
  }),
  scroll: optional(Struct({
    speed: optional(Finite.check(isGreaterThanOrEqualTo(1e-3))).annotate({
      description: "Distance scrolled per input tick"
    }),
    acceleration: optional(Boolean).annotate({
      description: "Accelerate scrolling from repeated input"
    })
  })).annotate({
    description: "Scrolling behavior"
  }),
  attention: optional(Struct({
    notifications: optional(Boolean).annotate({
      description: "Show system notifications"
    }),
    sound: optional(Boolean).annotate({
      description: "Play attention sounds"
    }),
    volume: optional(Finite.check(isGreaterThanOrEqualTo(0), isLessThanOrEqualTo(1))).annotate({
      description: "Attention sound volume from 0 to 1"
    }),
    sound_pack: optional(String).annotate({
      description: "Active attention sound pack ID"
    }),
    sounds: optional(Record(AttentionSoundName, optionalKey(String))).annotate({
      description: "Sound file overrides by attention event"
    })
  })).annotate({
    description: "System notification and sound settings"
  }),
  diffs: optional(Struct({
    source: optional(DiffSource).annotate({
      description: "Initial diff source; defaults to 'branch' (branch and uncommitted changes). 'turn' shows the session's last turn and falls back to 'branch' outside a session"
    }),
    wrap: optional(Literals(["word", "none"])).annotate({
      description: "Line wrapping behavior in diff output"
    }),
    tree: optional(Boolean).annotate({
      description: "Show the diff file tree"
    }),
    single: optional(Boolean).annotate({
      description: "Show only the selected file patch"
    }),
    fullscreen: optional(Boolean).annotate({
      description: "Open the diff side panel full screen; remembers the last full screen toggle"
    }),
    view: optional(Literals(["auto", "split", "unified"])).annotate({
      description: "Diff layout; 'auto' selects a layout from the available width"
    })
  })).annotate({
    description: "Diff presentation settings"
  }),
  terminal: optional(Struct({
    title: optional(Boolean).annotate({
      description: "Update the terminal window title"
    }),
    copy: optional(Literals(["manual", "select"])).annotate({
      description: "Copy text manually or immediately after selecting it"
    })
  })).annotate({
    description: "Terminal integration settings"
  }),
  prompt: optional(Struct({
    editor: optional(Boolean).annotate({
      description: "Include the active editor file or selection as prompt context"
    }),
    paste: optional(Literals(["compact", "full"])).annotate({
      description: "Display large pastes as compact placeholders or full text"
    }),
    image_preview: optional(Boolean).annotate({
      description: "Show image attachment previews above the prompt input"
    })
  })).annotate({
    description: "Prompt input behavior"
  }),
  session: optional(Struct({
    sidebar: optional(Literals(["auto", "hide"])).annotate({
      description: "Session sidebar visibility; 'auto' shows it when space permits"
    }),
    scrollbar: optional(Boolean).annotate({
      description: "Show the session transcript scrollbar"
    }),
    submit_scroll: optional(Literals(["bottom", "keep"])).annotate({
      description: "Jump to the latest message when sending a prompt, or keep the current transcript position"
    }),
    thinking: optional(Literals(["show", "hide"])).annotate({
      description: "Show or hide model reasoning by default"
    }),
    grouping: optional(Literals(["auto", "none"])).annotate({
      description: "Group related transcript items automatically or render each item separately"
    }),
    verbosity: optional(Literals(["low", "medium", "high"])).annotate({
      description: "Transcript detail level: low summarizes each run of tools and thoughts, high opens exploration and instruction groups"
    }),
    image_preview: optional(Boolean).annotate({
      description: "Show user attachment and tool-result images in the session transcript"
    }),
    tps: optional(Boolean).annotate({
      description: "Show output tokens per second while the model streams"
    }),
    markdown: optional(Literals(["source", "rendered"])).annotate({
      description: "Show Markdown syntax markers or conceal them in rendered transcript content"
    }),
    new_location: optional(Literals(["launch", "inherit"])).annotate({
      description: "Start new sessions in the TUI launch directory or inherit the active session location"
    }),
    permissions: optional(Literals(["prompt", "autoaccept"])).annotate({
      description: "Prompt for permission requests or accept them automatically"
    })
  })).annotate({
    description: "Session transcript presentation settings"
  }),
  tabs: optional(Struct({
    mode: optional(Literals(["auto", "on", "off"])).annotate({
      description: "Use session tabs always, never, or when the terminal environment supports them"
    }),
    enabled: optional(Boolean).annotate({
      description: "Legacy tab toggle; use mode instead"
    }),
    scope: optional(Literals(["global", "cwd"])).annotate({
      description: "Share tabs globally or keep a separate set for each working directory"
    }),
    layout: optional(Literals(["horizontal", "vertical"])).annotate({
      description: "Show tabs in a horizontal strip or vertical sidebar"
    }),
    indicators: optional(Literals(["status", "numbers"])).annotate({
      description: "Show status icons or always show tab numbers"
    })
  })).annotate({
    description: "Tab strip settings"
  }),
  mini: optional(Struct({
    thinking: optional(Literals(["show", "hide"])).annotate({
      description: "Show or hide model reasoning"
    }),
    tools: optional(Literals(["show", "hide"])).annotate({
      description: "Show or hide tool calls and the assistant text that precedes them"
    }),
    shell_output: optional(Literals(["show", "hide"])).annotate({
      description: "Show or hide raw shell tool output"
    }),
    turn_summary: optional(Literals(["show", "hide"])).annotate({
      description: "Show or hide the agent, model, and duration summary in scrollback"
    }),
    footer: optional(Literals(["show", "hide"])).annotate({
      description: "Show or hide persistent activity, model, usage, and context details in the footer"
    }),
    splash: optional(Literals(["show", "hide"])).annotate({
      description: "Show or hide the entry and exit splash banners"
    }),
    work_spinner: optional(MiniWorkSpinner).annotate({
      description: "Work spinner animation in the Mini footer (default: block-soft-slide)"
    }),
    mono: optional(Boolean).annotate({
      description: "Use monochrome ASCII output"
    }),
    replay: optional(Boolean).annotate({
      description: "Restore session history on resume and terminal resize"
    }),
    replay_limit: optional(Int.check(isGreaterThan(0))).annotate({
      description: "Maximum number of newest messages restored during replay"
    })
  })).annotate({
    description: "Mini transcript presentation settings"
  }),
  debug: optional(Struct({
    devtools: optional(Boolean).annotate({
      description: "Show the DevTools debug bar"
    }),
    timing: optional(Boolean).annotate({
      description: "Show time-to-first-draw diagnostics"
    }),
    turn_tokens: optional(Union([Boolean, Literal("verbose")])).annotate({
      description: "Show per-turn token usage diagnostics, optionally with tool call inputs"
    })
  })).annotate({
    description: "Debugging settings"
  }),
  experimental: optional(Record(String, Boolean)).annotate({
    description: "Experimental features that may change or be removed at any time"
  }),
  animations: optional(Boolean).annotate({
    description: "Enable interface animations"
  }),
  highlights: optional(Boolean).annotate({
    description: "Show the release highlights once after OpenCode updates"
  }),
  mouse: optional(Boolean).annotate({
    description: "Enable terminal mouse capture"
  }),
  cursor: optional(Cursor)
});
function resolve(input, options) {
  const tabsMode = input.tabs?.mode ?? (input.tabs?.enabled === void 0 ? "auto" : input.tabs.enabled ? "on" : "off");
  const environment = options.environment ?? process.env;
  const keybinds = {
    ...input.keybinds
  };
  if (!options.terminalSuspend) {
    keybinds["terminal.suspend"] = "none";
    if (keybinds["input.undo"] === void 0) {
      const inputUndo = defaultValue("input.undo");
      keybinds["input.undo"] = ["ctrl+z", ...typeof inputUndo === "string" ? inputUndo.split(",") : []].filter((value, index, values) => values.indexOf(value) === index).join(",");
    }
  }
  return {
    ...input,
    attention: {
      notifications: input.attention?.notifications ?? false,
      sound: input.attention?.sound ?? false,
      volume: input.attention?.volume ?? 0.4,
      sound_pack: input.attention?.sound_pack ?? "opencode.default",
      sounds: input.attention?.sounds ?? {}
    },
    keybinds: createBindingLookup(toBindingConfig(parse(keybinds)), {
      bindingDefaults: bindingDefaults()
    }),
    leader: {
      timeout: input.leader?.timeout ?? 2e3
    },
    mouse: input.mouse ?? true,
    cursor: {
      style: input.cursor?.style ?? "block",
      blinking: input.cursor?.blinking ?? true
    },
    session: {
      ...input.session,
      new_location: input.session?.new_location ?? "launch",
      permissions: input.session?.permissions ?? "prompt",
      tps: input.session?.tps ?? true
    },
    tabs: {
      ...input.tabs,
      mode: tabsMode,
      // herdr sets HERDR_ENV; Herdr.app (herdr-core) panes set HC_TERMINAL_ID instead.
      enabled: tabsMode === "on" || tabsMode === "auto" && environment.HERDR_ENV !== "1" && !environment.HC_TERMINAL_ID,
      scope: input.tabs?.scope ?? "cwd",
      layout: input.tabs?.layout ?? "horizontal",
      indicators: input.tabs?.indicators ?? "status"
    }
  };
}
const ConfigContext = createContext();
function ConfigProvider(props) {
  const [config, setConfig] = createStore(props.config);
  const host = props.service;
  const apply = (info) => setConfig(reconcile(resolve(info, props.options ?? {
    terminalSuspend: true
  })));
  let pending = Promise.resolve();
  const update = async (update2) => {
    if (!host) throw new Error("Config updates are not available");
    const save = pending.then(async () => {
      const info = await host.update(update2);
      apply(info);
      return info;
    });
    pending = save.catch(() => {
    });
    return save;
  };
  const watchers = host?.path ? watchFile(host.path, () => {
    pending = pending.then(() => host.get()).then(apply).catch(() => {
    });
  }) : [];
  onCleanup(() => watchers.forEach((watcher) => watcher?.close()));
  return createComponent2(ConfigContext.Provider, {
    get value() {
      return {
        data: config,
        path: host?.path,
        update
      };
    },
    get children() {
      return props.children;
    }
  });
}
function watchFile(file, reload) {
  const watcher = safeWatch(path__default.dirname(file), reload);
  if (!lstatSync(file, {
    throwIfNoEntry: false
  })?.isSymbolicLink() || !existsSync(file)) return [watcher];
  const target = realpathSync(file);
  if (path__default.dirname(target) === realpathSync(path__default.dirname(file))) return [watcher];
  return [watcher, safeWatch(path__default.dirname(target), (_event, filename) => {
    if (filename === null || filename === path__default.basename(target)) reload();
  })];
}
function useConfig() {
  const value = useContext(ConfigContext);
  if (!value) throw new Error("ConfigProvider is missing");
  return value;
}
function useCursorStyle() {
  const config = useConfig();
  return createMemo(() => ({
    style: config.data.cursor.style,
    blinking: config.data.cursor.blinking
  }));
}
function useNewDesigns() {
  const config = useConfig();
  return () => config.data.experimental?.["new-designs"] !== false;
}
function useSessionFindExperiment() {
  const config = useConfig();
  return () => config.data.experimental?.["session-find"] === true;
}
function useClientMcpExperiment() {
  const config = useConfig();
  return () => config.data.experimental?.["client-mcp"] === true;
}

export { AttentionSoundName, ConfigProvider, Cursor, DiffSource, Info, MiniWorkSpinner, Plugin, resolve, useClientMcpExperiment, useConfig, useCursorStyle, useNewDesigns, useSessionFindExperiment };
