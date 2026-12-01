import { useRenderer, useTerminalDimensions, createElement, setProp, insert, createComponent as createComponent2, insertNode, memo as memo2, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createMemo, createSignal, createEffect, onCleanup, Show, For, Switch, Match } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { OneCellSpinner } from '../component/one-cell-spinner.mjs';
import { SEED_LAUNCH, SEED_MONO, WORK_SPINNERS } from '../ui/one-cell-motion.mjs';
import { entrySplashLayout } from './splash.mjs';
import { RUN_SUBAGENT_PANEL_ROWS, RunSubagentSelectBody, RunQueuedPromptSelectBody, RunCommandMenuBody, RunAgentSelectBody, RunModelSelectBody, RunVariantSelectBody, RunSettingsBody } from './footer.command.mjs';
import { RunFooterMenu, FOOTER_MENU_ROWS } from './footer.menu.mjs';
import { RunFooterSubagentBody } from './footer.subagent.mjs';
import { createPromptState, RunPromptBody } from './footer.prompt.mjs';
import { promptAppend } from './prompt.shared.mjs';
import { RunPermissionBody } from './footer.permission.mjs';
import { RunFormBody } from './footer.form.mjs';
import { createFormBodyState } from './form.shared.mjs';
import { footerStatuslinePolicy } from './footer.width.mjs';
import { Keymap } from '../context/keymap.mjs';
import { modelInfo } from './variant.shared.mjs';
import { monoShortcut } from './mono.mjs';
import { stringWidth } from '../util/string-width.node.mjs';
import { formatContextUsage } from '../util/session.mjs';
import { errorMessage } from '../util/error.mjs';
import { createSingleFlight } from '../util/single-flight.mjs';
import { RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';
import { TextBuffer2, TextBufferView2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD"
});
const EMPTY_BORDER = {
  topLeft: "",
  bottomLeft: "",
  vertical: "",
  topRight: "",
  bottomRight: "",
  horizontal: " ",
  bottomT: "",
  topT: "",
  cross: "",
  leftT: "",
  rightT: ""
};
function RunFooterView(props) {
  const renderer = useRenderer();
  const term = useTerminalDimensions();
  const width = createMemo(() => term().width);
  const startup = createMemo(() => {
    const value = props.startup?.();
    return value ? entrySplashLayout({
      ...value,
      width: width(),
      mono: props.mono
    }) : void 0;
  });
  const active = createMemo(() => props.view?.() ?? {
    type: "prompt"
  });
  const subagent = createMemo(() => {
    return props.subagent?.() ?? {
      tabs: [],
      details: {},
      permissions: [],
      forms: []
    };
  });
  const [route, setRoute] = createSignal({
    type: "composer"
  });
  const [subagentMenuRows, setSubagentMenuRows] = createSignal(RUN_SUBAGENT_PANEL_ROWS);
  const queuedPrompts = createMemo(() => props.queuedPrompts?.() ?? []);
  const queue = createMemo(() => queuedPrompts().filter((item) => item.delivery === "queue"));
  const prompt = createMemo(() => active().type === "prompt" && route().type === "composer");
  const selectingSubagent = createMemo(() => active().type === "prompt" && route().type === "subagent-menu");
  const selectingQueued = createMemo(() => active().type === "prompt" && route().type === "queued-menu");
  const inspecting = createMemo(() => active().type === "prompt" && route().type === "subagent");
  const commanding = createMemo(() => active().type === "prompt" && route().type === "command");
  const agenting = createMemo(() => active().type === "prompt" && route().type === "agent");
  const modeling = createMemo(() => active().type === "prompt" && route().type === "model");
  const varianting = createMemo(() => active().type === "prompt" && route().type === "variant");
  const setting = createMemo(() => active().type === "prompt" && route().type === "settings");
  const panel = createMemo(() => active().type === "permission" || active().type === "form" || selectingQueued() || selectingSubagent() || commanding() || agenting() || modeling() || varianting() || setting());
  const selected = createMemo(() => {
    const current = route();
    return current.type === "subagent" ? current.sessionID : void 0;
  });
  const tabs = createMemo(() => subagent().tabs);
  const activeTabs = createMemo(() => tabs().filter((item) => item.status === "running"));
  const selectedTab = createMemo(() => tabs().find((item) => item.sessionID === selected()));
  const selectedIndex = createMemo(() => {
    const sessionID = selected();
    if (!sessionID) {
      return 0;
    }
    return tabs().findIndex((item) => item.sessionID === sessionID) + 1;
  });
  const model = createMemo(() => {
    const current = props.currentModel();
    return current ? modelInfo(props.providers(), current) : void 0;
  });
  const detail = createMemo(() => {
    const current = route();
    return current.type === "subagent" ? subagent().details[current.sessionID] : void 0;
  });
  const shortcuts = Keymap.useShortcuts();
  const shortcut = (id) => monoShortcut(shortcuts.get(id) ?? "", props.mono);
  const command = () => shortcut("command.palette.show");
  const subagentShortcut = () => shortcut("session.child.first");
  const queuedShortcut = () => shortcut("session.queued_prompts");
  const subagentInterruptShortcut = () => shortcut("composer.subagent.interrupt");
  const interrupt = () => shortcut("session.interrupt");
  const variantCycle = () => monoShortcut(shortcuts.all("variant.cycle") ?? "", props.mono);
  const clearShortcut = () => shortcut("prompt.clear");
  const busy = createMemo(() => props.state().phase === "running");
  const started = createMemo(() => busy() ? performance.now() : void 0);
  const statusWidth = createMemo(() => Math.max(1, width() - (busy() ? 2 : 0)));
  const armed = createMemo(() => props.state().interrupt > 0);
  const exiting = createMemo(() => props.state().exit > 0);
  const usage = createMemo(() => props.state().usage);
  const contextUsage = createMemo(() => {
    const current = usage();
    return current && current.tokens > 0 ? formatContextUsage(current.tokens, current.percent) : "";
  });
  const cost = createMemo(() => usage()?.cost ? money.format(usage().cost) : "");
  const takeover = createMemo(() => exiting() || busy() && armed() || !!props.state().notice.trim());
  const footerDetails = createMemo(() => props.miniSettings().footer === "show" && !takeover());
  const interruptLabel = createMemo(() => {
    if (!interrupt()) {
      return;
    }
    return interrupt() === "escape" ? "esc" : interrupt();
  });
  const runTheme = createMemo(() => props.theme());
  const theme = createMemo(() => runTheme().footer);
  const agentColor = createMemo(() => {
    const colors = theme().categorical;
    const agents = props.agents().filter((agent) => !agent.hidden);
    const index = agents.findIndex((agent) => agent.id === props.currentAgentID());
    const color = agents[index]?.color;
    if (!props.mono && color) return RGBA2.fromHex(color);
    return colors[Math.max(0, index) % colors.length];
  });
  const block = createMemo(() => runTheme().block);
  const footerStatus = createMemo(() => {
    const current = model()?.model ?? props.state().model.trim();
    const variant = props.currentVariant();
    const details = [busy() ? "running" : "idle", `agent ${props.currentAgent()}`];
    if (current) details.push(variant ? `${current} ${variant}` : current);
    if (contextUsage()) details.push(contextUsage());
    if (cost()) details.push(cost());
    if (queuedPrompts().length > 0) details.push(`${queuedPrompts().length} pending`);
    if (activeTabs().length > 0) details.push(`${activeTabs().length} subagent${activeTabs().length === 1 ? "" : "s"}`);
    return details.join(props.mono ? " - " : " · ");
  });
  const permission = createMemo(() => {
    const view = active();
    return view.type === "permission" ? view : void 0;
  });
  const form = createMemo(() => {
    const view = active();
    return view.type === "form" ? view : void 0;
  });
  const formStates = /* @__PURE__ */ new Map();
  const settledForms = /* @__PURE__ */ new Set();
  let formsAbsent = true;
  createEffect(() => {
    const view = active();
    if (view.type === "form") {
      formsAbsent = false;
      return;
    }
    if (view.type === "permission") return;
    formsAbsent = true;
    formStates.clear();
    settledForms.clear();
  });
  const promptView = createMemo(() => {
    if (active().type !== "prompt") {
      return active().type;
    }
    const current = route();
    return current.type === "composer" ? "prompt" : current.type;
  });
  const openRoute = (next) => {
    setRoute(next);
    props.onSubagentSelect?.(void 0);
  };
  const openCommand = () => {
    openRoute({
      type: "command"
    });
  };
  const openModel = () => {
    openRoute({
      type: "model"
    });
  };
  const openAgent = () => {
    openRoute({
      type: "agent"
    });
  };
  const openVariant = () => {
    openRoute({
      type: "variant"
    });
  };
  const openSettings = () => {
    openRoute({
      type: "settings"
    });
  };
  const openSubagentMenu = () => {
    if (tabs().length === 0) {
      return;
    }
    openRoute({
      type: "subagent-menu"
    });
  };
  const openQueuedMenu = () => {
    if (queuedPrompts().length === 0) return;
    openRoute({
      type: "queued-menu"
    });
  };
  const closePanel = () => {
    setRoute({
      type: "composer"
    });
  };
  const runQueuedAction = createSingleFlight();
  const queuedPromptAction = async (action, inboxID, failureLabel) => {
    const run = props.onQueuedPromptAction;
    if (!run) return false;
    const result = await runQueuedAction(inboxID, async () => {
      const error = await run(action, inboxID).then(() => void 0, (error2) => error2);
      if (!error) return true;
      props.onStatus(`failed to ${failureLabel ?? (action === "cancel" ? "delete" : action)} pending prompt: ${errorMessage(error)}`);
      return false;
    });
    return result ?? false;
  };
  const openTab = (sessionID) => {
    setRoute({
      type: "subagent",
      sessionID
    });
    props.onSubagentSelect?.(sessionID);
  };
  const closeTab = () => {
    openRoute({
      type: "composer"
    });
  };
  const cycleTab = (dir) => {
    if (tabs().length === 0) {
      return;
    }
    const routeState = route();
    const current = routeState.type === "subagent" ? tabs().findIndex((item) => item.sessionID === routeState.sessionID) : -1;
    const index = current === -1 ? 0 : (current + dir + tabs().length) % tabs().length;
    const next = tabs()[index];
    if (!next) {
      return;
    }
    openTab(next.sessionID);
  };
  const [promptRows, setPromptRows] = createSignal(1);
  const composer = createPromptState({
    directory: props.directory,
    findFiles: props.findFiles,
    agents: props.agents,
    references: props.references,
    commands: props.commands,
    state: props.state,
    view: promptView,
    prompt,
    width,
    statusRows: () => menu() ? 0 : statusRows(),
    theme,
    mono: () => props.mono,
    imagePreview: props.tuiConfig.prompt?.image_preview,
    clipboard: props.clipboard,
    history: props.history,
    queuedPrompts: queue,
    onQueuedPromptSteer: (inboxID) => queuedPromptAction("steer", inboxID),
    onSubmit: props.onSubmit,
    onCycle: props.onCycle,
    onInterrupt: props.onInterrupt,
    onEditorOpen: props.onEditorOpen,
    onInputClear: props.onInputClear,
    onExitRequest: props.onExitRequest,
    onExit: props.onExit,
    onSettings: openSettings,
    onRows: setPromptRows,
    onStatus: props.onStatus
  });
  const shell = createMemo(() => prompt() && composer.shell());
  const menu = createMemo(() => prompt() && composer.visible());
  const stateStatus = createMemo(() => props.state().status.trim());
  const notice = createMemo(() => props.state().notice.trim());
  const statusText = createMemo(() => {
    if (exiting() || busy() && armed()) {
      const key = exiting() ? clearShortcut() : interruptLabel();
      const action = exiting() ? "exit" : "stop";
      if (!key) return exiting() ? "Exit pending" : "Stop pending";
      const phrases = [`Press ${key} again to ${exiting() ? "exit" : "interrupt"}`, `${key} again to ${exiting() ? "exit" : "interrupt"}`, `${key} again: ${action}`, `${key} ${action}`];
      return phrases.find((text) => stringWidth(text) <= statusWidth()) ?? phrases[phrases.length - 1];
    }
    if (notice()) return notice();
    if (!footerDetails()) return shell() ? "Shell" : "";
    if (busy()) {
      if (stateStatus() === "reconnecting") return "reconnecting";
      return interruptLabel() ? `${interruptLabel()} stop` : "Running";
    }
    return stateStatus() || (shell() ? "Shell" : "");
  });
  const agentStatus = createMemo(() => {
    if (!footerDetails() || !prompt() || shell()) return void 0;
    return props.currentAgent();
  });
  const modelStatus = createMemo(() => {
    const current = model()?.model ?? props.state().model.trim();
    if (!footerDetails() || !prompt() || shell() || !current) return;
    return {
      model: current,
      provider: model()?.provider,
      variant: props.currentVariant()
    };
  });
  const statusColor = createMemo(() => {
    if (exiting()) {
      return theme().error;
    }
    if (armed()) {
      return theme().warning;
    }
    if (busy() || notice().length > 0 || stateStatus().length > 0) {
      return theme().text;
    }
    return theme().muted;
  });
  const contextHintCandidates = createMemo(() => {
    if (!footerDetails() || !prompt() || shell()) {
      return [];
    }
    const items = [];
    if (queuedPrompts().length > 0 && queuedShortcut()) {
      items.push({
        id: "queued",
        key: queuedShortcut(),
        label: `${queuedPrompts().length} pending`
      });
    }
    if (activeTabs().length > 0 && subagentShortcut()) {
      items.push({
        id: "subagents",
        key: subagentShortcut(),
        label: `${activeTabs().length} sub`,
        expanded: `${activeTabs().length} subagent${activeTabs().length === 1 ? "" : "s"}`
      });
    }
    return items;
  });
  const commandHint = createMemo(() => {
    if (!prompt() || takeover() || shell()) return;
    if (command()) {
      return {
        key: command(),
        label: "menu"
      };
    }
  });
  const statuslineLayout = createMemo(() => {
    const info = modelStatus();
    return footerStatuslinePolicy({
      width: width(),
      mono: props.mono,
      status: {
        text: statusText(),
        expanded: footerDetails() && busy() && interruptLabel() ? `${interruptLabel()} interrupt` : void 0
      },
      escape: shell() && !takeover() ? {
        key: "esc",
        label: "normal"
      } : void 0,
      work: contextHintCandidates(),
      model: info ? {
        name: info.model,
        variant: info.variant
      } : void 0,
      agent: agentStatus(),
      context: footerDetails() && contextUsage() ? {
        compact: usage()?.percent === void 0 ? contextUsage() : `${usage().percent}% ctx`,
        full: contextUsage()
      } : void 0,
      cost: footerDetails() ? cost() : void 0,
      provider: info?.provider,
      menu: commandHint(),
      spinner: busy() ? props.mono ? "*" : "▪" : void 0
    });
  });
  const statusSections = createMemo(() => statuslineLayout().groups.filter((group) => group.id !== "spinner"));
  const statusColors = createMemo(() => ({
    text: theme().text,
    muted: theme().muted,
    agent: agentColor(),
    status: statusColor()
  }));
  const statusRows = createMemo(() => {
    const text = statusSections().map((group) => group.parts.map((part) => part.text).join("")).join(props.mono ? " - " : " · ");
    if (stringWidth(text) <= statusWidth() && !text.includes("\n")) return 1;
    const buffer = TextBuffer2.create(renderer.widthMethod, renderer.nativeScene);
    const view = TextBufferView2.create(buffer);
    buffer.setText(text);
    view.setWrapMode("word");
    view.setWrapWidth(statusWidth());
    const rows = Math.max(1, view.getVirtualLineCount());
    view.destroy();
    buffer.destroy();
    return rows;
  });
  createEffect(() => {
    props.onRows(promptRows() + (!panel() && !menu() && !inspecting() ? statusRows() : 0) - 1);
  });
  createEffect(() => {
    props.onRequestExit?.(composer.requestExit);
  });
  onCleanup(() => {
    props.onRequestExit?.(void 0);
  });
  const clearScreen = () => {
    if (renderer.isDestroyed) return;
    if (renderer.screenMode !== "split-footer") return;
    if (renderer.externalOutputMode !== "capture-stdout") return;
    if (renderer.currentControlState === "explicit_suspended") return;
    renderer.resetSplitFooterForReplay({
      clearSavedLines: false
    });
  };
  Keymap.createLayer(() => ({
    commands: [{
      id: "app.clear",
      title: "Clear screen",
      group: "System",
      run: clearScreen
    }]
  }));
  Keymap.createLayer(() => ({
    enabled: active().type === "prompt" && route().type === "composer" && !composer.visible(),
    commands: [{
      id: "command.palette.show",
      title: "Open command palette",
      group: "Prompt",
      run: openCommand
    }, {
      id: "variant.cycle",
      title: "Cycle model variant",
      group: "Model",
      run: props.onCycle
    }]
  }));
  Keymap.createLayer(() => ({
    enabled: active().type === "prompt" && route().type === "composer" && tabs().length > 0,
    commands: [{
      id: "session.child.first",
      title: "View subagents",
      group: "Session",
      run: openSubagentMenu
    }]
  }));
  Keymap.createLayer(() => ({
    enabled: active().type === "prompt" && route().type === "composer" && queuedPrompts().length > 0,
    commands: [{
      id: "session.queued_prompts",
      title: "View pending prompts",
      group: "Prompt",
      run: openQueuedMenu
    }]
  }));
  Keymap.createLayer(() => ({
    enabled: active().type === "prompt" && route().type === "subagent" && selectedTab()?.status === "running" && !!props.onSubagentInterrupt,
    priority: 1,
    commands: [{
      id: "composer.subagent.interrupt",
      title: "Interrupt subagent",
      group: "Session",
      run: () => {
        const current = selectedTab();
        if (current?.status !== "running") {
          return;
        }
        props.onSubagentInterrupt?.(current.sessionID);
      }
    }]
  }));
  createEffect(() => {
    const current = route();
    if (current.type !== "subagent") {
      return;
    }
    if (tabs().some((item) => item.sessionID === current.sessionID)) {
      return;
    }
    closeTab();
  });
  createEffect(() => {
    if (route().type !== "subagent-menu") {
      return;
    }
    if (tabs().length > 0) {
      return;
    }
    closePanel();
  });
  createEffect(() => {
    if (route().type !== "queued-menu" || queuedPrompts().length > 0) return;
    closePanel();
  });
  createEffect(() => {
    if (active().type === "prompt") {
      return;
    }
    const current = route();
    if (current.type !== "command" && current.type !== "agent" && current.type !== "model" && current.type !== "variant" && current.type !== "settings" && current.type !== "queued-menu" && current.type !== "subagent-menu") {
      return;
    }
    closePanel();
  });
  createEffect(() => {
    props.onLayout({
      route: route(),
      subagentRows: subagentMenuRows()
    });
  });
  return (() => {
    var _el$ = createElement("box");
    setProp(_el$, "width", "100%");
    setProp(_el$, "height", "100%");
    setProp(_el$, "border", false);
    setProp(_el$, "backgroundColor", "transparent");
    setProp(_el$, "flexDirection", "column");
    setProp(_el$, "gap", 0);
    setProp(_el$, "padding", 0);
    insert(_el$, createComponent2(Show, {
      get when() {
        return startup();
      },
      children: (layout) => (() => {
        var _el$4 = createElement("box"), _el$5 = createElement("text"), _el$6 = createElement("span");
        insertNode(_el$4, _el$5);
        setProp(_el$4, "id", "mini-startup");
        setProp(_el$4, "height", 1);
        setProp(_el$4, "flexShrink", 0);
        setProp(_el$4, "flexDirection", "row");
        insert(_el$4, createComponent2(Show, {
          get when() {
            return layout().label.startsWith("▪");
          },
          get children() {
            return createComponent2(OneCellSpinner, {
              animation: SEED_LAUNCH,
              get color() {
                return runTheme().splash.right;
              },
              get animations() {
                return props.tuiConfig.animations;
              }
            });
          }
        }), _el$5);
        insertNode(_el$5, _el$6);
        setProp(_el$5, "wrapMode", "none");
        insert(_el$5, (() => {
          var _c$ = memo2(() => !!layout().label.startsWith("▪"));
          return () => _c$() ? layout().label.slice(1) : layout().label;
        })(), _el$6);
        insert(_el$6, () => layout().metadata);
        effect((_p$) => {
          var _v$3 = runTheme().splash.right, _v$4 = {
            fg: runTheme().splash.left
          };
          _v$3 !== _p$.e && (_p$.e = setProp(_el$5, "fg", _v$3, _p$.e));
          _v$4 !== _p$.t && (_p$.t = setProp(_el$6, "style", _v$4, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$4;
      })()
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return panel() || inspecting();
      },
      get children() {
        var _el$2 = createElement("box");
        setProp(_el$2, "width", "100%");
        setProp(_el$2, "height", 1);
        setProp(_el$2, "flexShrink", 0);
        setProp(_el$2, "backgroundColor", "transparent");
        return _el$2;
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return inspecting();
      },
      get fallback() {
        return (() => {
          var _el$7 = createElement("box");
          setProp(_el$7, "width", "100%");
          setProp(_el$7, "flexDirection", "column");
          setProp(_el$7, "gap", 0);
          insert(_el$7, createComponent2(For, {
            get each() {
              return [promptView()];
            },
            children: () => (() => {
              var _el$1 = createElement("box"), _el$10 = createElement("box"), _el$11 = createElement("box");
              insertNode(_el$1, _el$10);
              setProp(_el$1, "width", "100%");
              setProp(_el$1, "flexShrink", 0);
              insertNode(_el$10, _el$11);
              setProp(_el$10, "width", "100%");
              setProp(_el$10, "flexGrow", 1);
              setProp(_el$10, "paddingLeft", 0);
              setProp(_el$10, "paddingRight", 0);
              setProp(_el$10, "paddingTop", 0);
              setProp(_el$10, "flexDirection", "column");
              setProp(_el$10, "gap", 0);
              setProp(_el$11, "width", "100%");
              setProp(_el$11, "flexGrow", 1);
              setProp(_el$11, "flexShrink", 1);
              setProp(_el$11, "flexDirection", "column");
              insert(_el$11, createComponent2(Switch, {
                get children() {
                  return [createComponent2(Match, {
                    get when() {
                      return memo2(() => active().type === "prompt")() && route().type === "composer";
                    },
                    get children() {
                      return createComponent2(RunPromptBody, {
                        theme,
                        get cursorStyle() {
                          return props.tuiConfig.cursor;
                        },
                        background: () => runTheme().background,
                        rail: () => shell() ? theme().formfieldFocusedText : agentColor(),
                        get mono() {
                          return props.mono;
                        },
                        get placeholder() {
                          return composer.placeholder;
                        },
                        get onSubmit() {
                          return composer.onSubmit;
                        },
                        get onKeyDown() {
                          return composer.onKeyDown;
                        },
                        get onPaste() {
                          return composer.onPaste;
                        },
                        get images() {
                          return composer.images;
                        },
                        get layout() {
                          return composer.layout;
                        },
                        get onContentChange() {
                          return composer.onContentChange;
                        },
                        get onSizeChange() {
                          return composer.onSizeChange;
                        },
                        get bind() {
                          return composer.bind;
                        }
                      });
                    }
                  }), createComponent2(Match, {
                    get when() {
                      return selectingSubagent();
                    },
                    get children() {
                      return createComponent2(RunSubagentSelectBody, {
                        theme,
                        tabs,
                        current: selected,
                        onClose: closePanel,
                        onSelect: openTab,
                        onRows: setSubagentMenuRows,
                        get mono() {
                          return props.mono;
                        }
                      });
                    }
                  }), createComponent2(Match, {
                    get when() {
                      return selectingQueued();
                    },
                    get children() {
                      return createComponent2(RunQueuedPromptSelectBody, {
                        theme,
                        prompts: queuedPrompts,
                        onClose: closePanel,
                        onSelect: async (item) => {
                          if (await queuedPromptAction(item.delivery === "queue" ? "steer" : "queue", item.messageID)) closePanel();
                        },
                        onUndo: async (item) => {
                          const current = composer.current();
                          if (current.mode === "shell" && current.text) {
                            props.onStatus("leave shell mode before undoing a queued prompt");
                            return;
                          }
                          if (!await queuedPromptAction("cancel", item.messageID, "undo")) return;
                          closePanel();
                          composer.replacePrompt(promptAppend(composer.current(), item.prompt, renderer.widthMethod));
                        },
                        onDelete: (item) => {
                          void queuedPromptAction("cancel", item.messageID);
                        },
                        onRows: setSubagentMenuRows,
                        get mono() {
                          return props.mono;
                        }
                      });
                    }
                  }), createComponent2(Match, {
                    get when() {
                      return commanding();
                    },
                    get children() {
                      return createComponent2(RunCommandMenuBody, {
                        theme,
                        get commands() {
                          return props.commands;
                        },
                        subagents: tabs,
                        queued: queuedPrompts,
                        get variants() {
                          return props.variants;
                        },
                        get variantCycle() {
                          return variantCycle();
                        },
                        onClose: closePanel,
                        onAgent: openAgent,
                        onModel: openModel,
                        onEditor: () => {
                          closePanel();
                          void composer.openEditor();
                        },
                        onSubagent: openSubagentMenu,
                        onQueued: openQueuedMenu,
                        onVariant: openVariant,
                        onSettings: openSettings,
                        onVariantCycle: () => {
                          props.onCycle();
                          closePanel();
                        },
                        onStatus: () => {
                          props.onStatus(footerStatus());
                          closePanel();
                        },
                        onCommand: (name) => {
                          composer.submitText(`/${name}`);
                          closePanel();
                        },
                        onNew: () => {
                          composer.submitText("/new");
                          closePanel();
                        },
                        onClear: () => {
                          closePanel();
                          clearScreen();
                        },
                        get onExit() {
                          return props.onExit;
                        },
                        get clearShortcut() {
                          return shortcut("app.clear");
                        },
                        get mono() {
                          return props.mono;
                        }
                      });
                    }
                  }), createComponent2(Match, {
                    get when() {
                      return agenting();
                    },
                    get children() {
                      return createComponent2(RunAgentSelectBody, {
                        theme,
                        get agents() {
                          return props.agents;
                        },
                        get current() {
                          return props.currentAgentID;
                        },
                        onClose: closePanel,
                        onSelect: (agent) => {
                          props.onAgentSelect(agent);
                          closePanel();
                        },
                        get mono() {
                          return props.mono;
                        }
                      });
                    }
                  }), createComponent2(Match, {
                    get when() {
                      return modeling();
                    },
                    get children() {
                      return createComponent2(RunModelSelectBody, {
                        theme,
                        get providers() {
                          return props.providers;
                        },
                        get current() {
                          return props.currentModel;
                        },
                        onClose: closePanel,
                        onSelect: (model2) => {
                          props.onModelSelect(model2);
                          closePanel();
                        },
                        get mono() {
                          return props.mono;
                        }
                      });
                    }
                  }), createComponent2(Match, {
                    get when() {
                      return varianting();
                    },
                    get children() {
                      return createComponent2(RunVariantSelectBody, {
                        theme,
                        get variants() {
                          return props.variants;
                        },
                        get current() {
                          return props.currentVariant;
                        },
                        onClose: closePanel,
                        onSelect: (variant) => {
                          props.onVariantSelect(variant);
                          closePanel();
                        },
                        get mono() {
                          return props.mono;
                        }
                      });
                    }
                  }), createComponent2(Match, {
                    get when() {
                      return setting();
                    },
                    get children() {
                      return createComponent2(RunSettingsBody, {
                        theme,
                        get settings() {
                          return props.miniSettings;
                        },
                        onClose: closePanel,
                        get onChange() {
                          return props.onMiniSettingChange;
                        },
                        get mono() {
                          return props.mono;
                        },
                        get animations() {
                          return props.tuiConfig.animations;
                        }
                      });
                    }
                  }), createComponent2(Match, {
                    get when() {
                      return active().type === "permission";
                    },
                    get children() {
                      return createComponent2(RunPermissionBody, {
                        get request() {
                          return permission().request;
                        },
                        get directory() {
                          return props.directory;
                        },
                        get theme() {
                          return theme();
                        },
                        get block() {
                          return block();
                        },
                        get onReply() {
                          return props.onPermissionReply;
                        },
                        get mono() {
                          return props.mono;
                        }
                      });
                    }
                  }), createComponent2(Match, {
                    get when() {
                      return active().type === "form";
                    },
                    get children() {
                      return createComponent2(For, {
                        get each() {
                          return memo2(() => !!form())() ? [form()] : [];
                        },
                        children: (value) => createComponent2(RunFormBody, {
                          get request() {
                            return value.request;
                          },
                          get theme() {
                            return theme();
                          },
                          get state() {
                            return formStates.get(value.request.id) ?? createFormBodyState(value.request);
                          },
                          onState: (state) => {
                            if (!formsAbsent && !settledForms.has(state.formID)) formStates.set(state.formID, state);
                          },
                          onReply: async (input) => {
                            await props.onFormReply(input);
                            settledForms.add(input.formID);
                            formStates.delete(input.formID);
                          },
                          onCancel: async (input) => {
                            await props.onFormCancel(input);
                            settledForms.add(input.formID);
                            formStates.delete(input.formID);
                          },
                          get mono() {
                            return props.mono;
                          }
                        })
                      });
                    }
                  })];
                }
              }));
              effect((_p$) => {
                var _v$8 = panel() || prompt() ? false : ["left"], _v$9 = panel() || prompt() ? void 0 : theme().border, _v$0 = panel() || prompt() ? void 0 : {
                  ...EMPTY_BORDER,
                  vertical: props.mono ? "|" : "█"
                }, _v$1 = panel() || prompt() ? "transparent" : theme().surface;
                _v$8 !== _p$.e && (_p$.e = setProp(_el$1, "border", _v$8, _p$.e));
                _v$9 !== _p$.t && (_p$.t = setProp(_el$1, "borderColor", _v$9, _p$.t));
                _v$0 !== _p$.a && (_p$.a = setProp(_el$1, "customBorderChars", _v$0, _p$.a));
                _v$1 !== _p$.o && (_p$.o = setProp(_el$10, "backgroundColor", _v$1, _p$.o));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0,
                o: void 0
              });
              return _el$1;
            })()
          }), null);
          insert(_el$7, createComponent2(Show, {
            get when() {
              return memo2(() => !!!panel())() && menu();
            },
            get children() {
              return createComponent2(RunFooterMenu, {
                theme,
                get items() {
                  return composer.options;
                },
                get selected() {
                  return composer.selected;
                },
                get offset() {
                  return composer.offset;
                },
                get rows() {
                  return composer.rows;
                },
                limit: FOOTER_MENU_ROWS,
                border: false,
                paddingLeft: 2,
                paddingRight: 2,
                get mono() {
                  return props.mono;
                }
              });
            }
          }), null);
          insert(_el$7, createComponent2(Show, {
            get when() {
              return memo2(() => !!!panel())() && !menu();
            },
            get children() {
              var _el$8 = createElement("box");
              setProp(_el$8, "id", "mini-statusline");
              setProp(_el$8, "width", "100%");
              setProp(_el$8, "flexDirection", "row");
              setProp(_el$8, "gap", 1);
              setProp(_el$8, "flexShrink", 0);
              setProp(_el$8, "backgroundColor", "transparent");
              insert(_el$8, createComponent2(Show, {
                get when() {
                  return busy();
                },
                get children() {
                  var _el$9 = createElement("box");
                  setProp(_el$9, "id", "mini-work-spinner");
                  setProp(_el$9, "width", 1);
                  setProp(_el$9, "flexShrink", 0);
                  insert(_el$9, createComponent2(OneCellSpinner, {
                    get animation() {
                      return memo2(() => !!props.mono)() ? SEED_MONO : WORK_SPINNERS[props.miniSettings().work_spinner];
                    },
                    get color() {
                      return agentColor();
                    },
                    get animations() {
                      return props.tuiConfig.animations;
                    },
                    get glow() {
                      return !props.mono;
                    },
                    get still() {
                      return props.mono ? "*" : void 0;
                    },
                    get age() {
                      return performance.now() - (started() ?? performance.now());
                    }
                  }));
                  return _el$9;
                }
              }), null);
              insert(_el$8, createComponent2(Show, {
                get when() {
                  return statusSections().length > 0;
                },
                get children() {
                  var _el$0 = createElement("text");
                  setProp(_el$0, "wrapMode", "word");
                  setProp(_el$0, "flexShrink", 0);
                  insert(_el$0, createComponent2(For, {
                    get each() {
                      return statusSections();
                    },
                    children: (section, index) => [createComponent2(Show, {
                      get when() {
                        return index() > 0;
                      },
                      get children() {
                        var _el$12 = createElement("span");
                        insert(_el$12, () => props.mono ? " - " : " · ");
                        effect((_$p) => setProp(_el$12, "style", {
                          fg: theme().muted
                        }, _$p));
                        return _el$12;
                      }
                    }), createComponent2(For, {
                      get each() {
                        return section.parts;
                      },
                      children: (part) => (() => {
                        var _el$13 = createElement("span");
                        insert(_el$13, () => part.text);
                        effect((_$p) => setProp(_el$13, "style", {
                          fg: statusColors()[part.tone]
                        }, _$p));
                        return _el$13;
                      })()
                    })]
                  }));
                  effect((_p$) => {
                    var _v$5 = statusColor(), _v$6 = statusWidth(), _v$7 = statusRows();
                    _v$5 !== _p$.e && (_p$.e = setProp(_el$0, "fg", _v$5, _p$.e));
                    _v$6 !== _p$.t && (_p$.t = setProp(_el$0, "width", _v$6, _p$.t));
                    _v$7 !== _p$.a && (_p$.a = setProp(_el$0, "height", _v$7, _p$.a));
                    return _p$;
                  }, {
                    e: void 0,
                    t: void 0,
                    a: void 0
                  });
                  return _el$0;
                }
              }), null);
              return _el$8;
            }
          }), null);
          return _el$7;
        })();
      },
      get children() {
        var _el$3 = createElement("box");
        setProp(_el$3, "width", "100%");
        setProp(_el$3, "flexGrow", 1);
        setProp(_el$3, "flexShrink", 1);
        setProp(_el$3, "border", ["left"]);
        insert(_el$3, createComponent2(RunFooterSubagentBody, {
          active: inspecting,
          theme: runTheme,
          tab: selectedTab,
          index: selectedIndex,
          total: () => tabs().length,
          detail,
          onCycle: cycleTab,
          onClose: closeTab,
          interrupt: () => subagentInterruptShortcut() || void 0,
          shellOutput: () => props.miniSettings().shell_output === "show",
          get mono() {
            return props.mono;
          },
          get markdown() {
            return props.tuiConfig.session?.markdown;
          }
        }));
        effect((_p$) => {
          var _v$ = theme().border, _v$2 = {
            ...EMPTY_BORDER,
            vertical: props.mono ? "|" : "┃"
          };
          _v$ !== _p$.e && (_p$.e = setProp(_el$3, "borderColor", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$3, "customBorderChars", _v$2, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$3;
      }
    }), null);
    return _el$;
  })();
}

export { RunFooterView };
